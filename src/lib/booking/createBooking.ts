import { NextResponse, after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateBookingRange } from "../availability";
import { sendConfirmation, sendRequestReceived } from "../notify/bookingMail";
import { findAlternatives } from "./alternatives";
import { generateBookingCode, generateManageToken, sha256Hex } from "./codes";
import { checkFormToken } from "./formToken";
import { isHoneypotFilled, parseBookingInput } from "./input";
import { getClientIp, rateLimit, spamChecksDisabled } from "./rateLimit";
import { formatRange, parseRange } from "./range";
import {
  getActiveResources,
  getActiveService,
  getBusinessBySlug,
  loadSchedule,
  rulesOf,
} from "./schedule";
import { isStaffOf } from "./session";

const MINUTE = 60_000;
const HOUR = 3_600_000;

function err(status: number, error: string, message: string, extra: object = {}) {
  return NextResponse.json({ error, message, ...extra }, { status });
}

type BookingRow = { id?: string; code: string; during: string; status: string };

function bookingBody(row: BookingRow, manageUrl?: string) {
  const r = parseRange(row.during);
  return {
    code: row.code,
    during: { start: r.start.toISOString(), end: r.end.toISOString() },
    status: row.status,
    ...(manageUrl ? { manageUrl } : {}),
  };
}

async function findByIdempotencyKey(admin: SupabaseClient, businessId: string, key: string) {
  const { data } = await admin
    .from("bookings")
    .select("code,during,status")
    .eq("business_id", businessId)
    .eq("idempotency_key", key)
    .maybeSingle();
  return (data as BookingRow | null) ?? null;
}

/**
 * POST /api/bookings: customer and staff paths.
 * Order (PRD FR-8): authentication path, rate limits, input shape, then the
 * rule checks (alignment, duration, hours, blackouts, lead time, max advance),
 * the per-email cap, and finally one atomic insert. The database exclusion
 * constraint is the real double-booking guard; 23P01 becomes 409 SLOT_TAKEN.
 */
export async function handleCreateBooking(request: Request): Promise<Response> {
  const admin = createAdminClient();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err(400, "INVALID_BODY", "Request body must be valid JSON.");
  }

  // Which venue, and is the caller staff of it?
  const slug =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>).businessSlug
      : undefined;
  if (typeof slug !== "string" || slug.trim() === "") {
    return err(422, "INVALID_INPUT", "Venue is required.", { field: "businessSlug" });
  }
  const business = await getBusinessBySlug(admin, slug.trim());
  if (!business) return err(404, "NOT_FOUND", "We couldn't find that venue.");

  const { staff, userId } = await isStaffOf(admin, business.id);
  const actor = staff ? "staff" : "customer";

  // Idempotent replay: return the original booking before anything else.
  const idempotencyKey = request.headers.get("idempotency-key")?.trim() || undefined;
  if (idempotencyKey !== undefined && idempotencyKey.length > 128) {
    return err(422, "INVALID_INPUT", "Idempotency-Key is too long.", { field: "Idempotency-Key" });
  }
  if (idempotencyKey) {
    const existing = await findByIdempotencyKey(admin, business.id, idempotencyKey);
    if (existing) return NextResponse.json(bookingBody(existing), { status: 200 });
  }

  // Spam control: customer path only.
  if (!staff) {
    const ip = getClientIp(request);
    const perIp = await rateLimit(admin, "book:ip", ip, 5, 600);
    if (!perIp.allowed) {
      return err(429, "RATE_LIMITED", "Too many attempts. Please try again later.", {
        retryAfter: perIp.retryAfter,
      });
    }
    const perBusiness = await rateLimit(admin, "book:business", business.id, 20, 60);
    if (!perBusiness.allowed) {
      return err(429, "RATE_LIMITED", "This venue is getting a lot of requests. Try again shortly.", {
        retryAfter: perBusiness.retryAfter,
      });
    }

    // Honeypot: bots get a fake success and nothing is stored.
    if (isHoneypotFilled(body)) {
      return NextResponse.json(
        { code: generateBookingCode(), during: null, status: "confirmed" },
        { status: 201 }
      );
    }

    if (!spamChecksDisabled()) {
      const secret = process.env.FORM_TOKEN_SECRET;
      if (!secret) {
        console.error("FORM_TOKEN_SECRET is not set");
        return err(500, "INTERNAL", "Something went wrong. Please try again.");
      }
      const token = (body as Record<string, unknown>).formToken;
      const verdict = checkFormToken(token, Date.now(), secret);
      if (verdict === "too_fast") {
        return err(422, "TOO_FAST", "That was quick. Please try again.", { field: "formToken" });
      }
      if (verdict !== "ok") {
        return err(422, "FORM_EXPIRED", "This form timed out. Please try again.", {
          field: "formToken",
        });
      }
    }
  }

  const parsed = parseBookingInput(body, { staff });
  if (!parsed.ok) {
    return err(422, "INVALID_INPUT", parsed.message, { field: parsed.field });
  }
  const input = parsed.value;

  const resources = await getActiveResources(admin, business.id);
  const resource = resources.find((r) => r.id === input.resourceId);
  if (!resource) {
    return err(422, "INVALID_INPUT", "That resource isn't available.", { field: "resourceId" });
  }

  const service = input.serviceId
    ? await getActiveService(admin, business.id, input.serviceId)
    : null;
  if (input.serviceId && !service) {
    return err(422, "INVALID_INPUT", "That service isn't available.", { field: "serviceId" });
  }

  // Rule checks
  const rules = rulesOf(business);
  const now = new Date();
  const longest = Math.max(rules.maxDurationMinutes, service?.duration_minutes ?? 0);
  const schedule = await loadSchedule(
    admin,
    business,
    resource.id,
    input.start,
    new Date(input.start.getTime() + longest * MINUTE)
  );

  const check = validateBookingRange({
    timezone: business.timezone,
    start: input.start,
    durationMinutes: input.durationMinutes,
    serviceDurationMinutes: service?.duration_minutes,
    windows: schedule.windows,
    blackouts: schedule.blackouts,
    rules,
    now,
    actor,
  });
  if (!check.ok) return err(422, check.code, check.message, { field: check.field });

  // Per-email cap on active future bookings (customer path only)
  if (!staff && input.customerEmail) {
    const { data } = await admin
      .from("bookings")
      .select("during")
      .eq("business_id", business.id)
      .eq("customer_email", input.customerEmail)
      .in("status", ["pending", "confirmed", "checked_in"])
      .limit(50);
    const active = ((data as { during: string }[] | null) ?? []).filter(
      (b) => parseRange(b.during).end.getTime() > now.getTime()
    ).length;
    if (active >= business.max_active_per_email) {
      return err(
        422,
        "LIMIT_ACTIVE_BOOKINGS",
        "You already have the maximum number of upcoming bookings with this venue.",
        { field: "customerEmail" }
      );
    }
  }

  // One atomic insert. The manage token exists only when there is an email.
  const status = !staff && business.require_approval ? "pending" : "confirmed";
  const manageToken = input.customerEmail ? generateManageToken() : null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const code = generateBookingCode();
    const { data, error } = await admin
      .from("bookings")
      .insert({
        business_id: business.id,
        resource_id: resource.id,
        service_id: service?.id ?? null,
        customer_name: input.customerName,
        customer_email: input.customerEmail ?? null,
        customer_phone: input.customerPhone ?? null,
        during: formatRange(input.start, check.end),
        buffer_minutes: business.buffer_minutes,
        status,
        source: staff ? "staff" : "web",
        code,
        manage_token_hash: manageToken ? sha256Hex(manageToken) : null,
        idempotency_key: idempotencyKey ?? null,
        notes: input.notes ?? null,
        expires_at:
          status === "pending"
            ? new Date(now.getTime() + business.pending_hold_hours * HOUR).toISOString()
            : null,
        created_by: staff ? userId : null,
      })
      .select("id,code,during,status")
      .single();

    if (!error) {
      const base = process.env.NEXT_PUBLIC_BASE_URL ?? "";
      const manageUrl = manageToken ? `${base}/manage/${code}#token=${manageToken}` : undefined;
      const row = data as BookingRow;

      /* Approval mode: a pending request gets "request received" with its manage link. */
      if (input.customerEmail && status === "pending" && row.id) {
        const range = parseRange(row.during);
        const bookingId = row.id;
        const to = input.customerEmail;
        const expiresAt = new Date(now.getTime() + business.pending_hold_hours * HOUR);
        after(() =>
          sendRequestReceived(admin, {
            business,
            resourceName: resource.name,
            booking: { id: bookingId, code, start: range.start, end: range.end },
            to,
            manageUrl,
            expiresAt,
          })
        );
      }
      if (manageUrl && input.customerEmail && status === "confirmed" && row.id) {
        const range = parseRange(row.during);
        const bookingId = row.id;
        const to = input.customerEmail;
        after(() =>
          sendConfirmation(admin, {
            business,
            resourceName: resource.name,
            booking: { id: bookingId, code, start: range.start, end: range.end },
            to,
            manageUrl,
          })
        );
      }
      return NextResponse.json(bookingBody(row, manageUrl), { status: 201 });
    }

    // Someone took the slot first (exclusion constraint): never a 500.
    if (error.code === "23P01") {
      const alternatives = await findAlternatives({
        timezone: business.timezone,
        requestedStart: input.start,
        durationMinutes: service ? undefined : check.durationMinutes,
        serviceDurationMinutes: service?.duration_minutes,
        requestedResourceId: resource.id,
        resources,
        loadSchedule: (rid, from, to) => loadSchedule(admin, business, rid, from, to),
        rules,
        now,
        actor,
      });
      return err(409, "SLOT_TAKEN", "Sorry, that time was just taken.", { alternatives });
    }

    if (error.code === "23505") {
      if (error.message.includes("idempotency")) {
        // A concurrent request with the same key won the race: replay it.
        const existing = idempotencyKey
          ? await findByIdempotencyKey(admin, business.id, idempotencyKey)
          : null;
        if (existing) return NextResponse.json(bookingBody(existing), { status: 200 });
      }
      if (error.message.includes("bookings_code_key")) continue; // rare code collision
    }

    console.error("booking insert failed", error.code, error.message);
    return err(500, "INTERNAL", "Something went wrong. Please try again.");
  }

  return err(500, "INTERNAL", "Something went wrong. Please try again.");
}
