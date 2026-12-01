import { NextResponse, after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendCancellation } from "../notify/bookingMail";
import { hashesMatch, sha256Hex } from "./codes";
import { getClientIp, rateLimit } from "./rateLimit";
import { parseRange } from "./range";
import { getBusinessById } from "./schedule";

const HOUR = 3_600_000;

function err(status: number, error: string, message: string, extra: object = {}) {
  return NextResponse.json({ error, message, ...extra }, { status });
}

interface Row {
  id: string;
  business_id: string;
  resource_id: string;
  code: string;
  status: string;
  during: string;
  customer_email: string | null;
  manage_token_hash: string | null;
}

async function loadByCode(admin: SupabaseClient, code: string): Promise<Row | null> {
  const { data } = await admin
    .from("bookings")
    .select("id,business_id,resource_id,code,status,during,customer_email,manage_token_hash")
    .eq("code", code.toUpperCase())
    .maybeSingle();
  return (data as Row | null) ?? null;
}

async function resourceName(admin: SupabaseClient, id: string): Promise<string> {
  const { data } = await admin.from("resources").select("name").eq("id", id).maybeSingle();
  return (data?.name as string | undefined) ?? "Booking";
}

/* GET /api/bookings/[code]/public: nothing personal, ever (PRD 8.2.1). */
export async function handlePublicStatus(request: Request, code: string): Promise<Response> {
  const admin = createAdminClient();
  const limited = await rateLimit(admin, "public:ip", getClientIp(request), 60, 60);
  if (!limited.allowed) {
    return err(429, "RATE_LIMITED", "Too many requests.", { retryAfter: limited.retryAfter });
  }

  const row = await loadByCode(admin, code);
  if (!row) return err(404, "NOT_FOUND", "We couldn't find that booking.");

  const [business, name] = await Promise.all([
    getBusinessById(admin, row.business_id),
    resourceName(admin, row.resource_id),
  ]);
  if (!business) return err(404, "NOT_FOUND", "We couldn't find that booking.");

  const r = parseRange(row.during);
  return NextResponse.json({
    businessName: business.name,
    resourceName: name,
    timezone: business.timezone,
    start: r.start.toISOString(),
    end: r.end.toISOString(),
    status: row.status,
  });
}

/* POST /api/bookings/[code]/cancel with the emailed manage token. */
export async function handleCancel(request: Request, code: string): Promise<Response> {
  const admin = createAdminClient();
  const limited = await rateLimit(admin, "public:ip", getClientIp(request), 60, 60);
  if (!limited.allowed) {
    return err(429, "RATE_LIMITED", "Too many requests.", { retryAfter: limited.retryAfter });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err(400, "INVALID_BODY", "Request body must be valid JSON.");
  }
  const token = (body as { manageToken?: unknown } | null)?.manageToken;
  if (typeof token !== "string" || token.length < 20 || token.length > 200) {
    return err(404, "NOT_FOUND", "This link isn't valid.");
  }

  const row = await loadByCode(admin, code);
  if (!row || !row.manage_token_hash || !hashesMatch(sha256Hex(token), row.manage_token_hash)) {
    return err(404, "NOT_FOUND", "This link isn't valid, or the booking has already ended.");
  }
  if (row.status !== "pending" && row.status !== "confirmed") {
    return err(409, "INVALID_TRANSITION", "This booking can't be cancelled.");
  }

  const business = await getBusinessById(admin, row.business_id);
  if (!business) return err(500, "INTERNAL", "Something went wrong. Please try again.");

  const range = parseRange(row.during);
  const now = new Date();
  if (range.start.getTime() - business.cancel_cutoff_hours * HOUR < now.getTime()) {
    return err(
      422,
      "CANCEL_CUTOFF_PASSED",
      `Cancellations close ${business.cancel_cutoff_hours} hours before the start. Please contact ${business.name} directly.`
    );
  }

  const { data: updated, error } = await admin
    .from("bookings")
    .update({
      status: "cancelled",
      cancelled_at: now.toISOString(),
      cancelled_by: null,
      cancel_reason: "customer",
      manage_token_hash: null,
    })
    .eq("id", row.id)
    .in("status", ["pending", "confirmed"])
    .select("id");
  if (error) {
    console.error("cancel failed", error.code, error.message);
    return err(500, "INTERNAL", "Something went wrong. Please try again.");
  }
  if (!updated || updated.length === 0) {
    return err(409, "INVALID_TRANSITION", "This booking can't be cancelled.");
  }

  after(async () => {
    await sendCancellation(admin, {
      business,
      resourceName: await resourceName(admin, row.resource_id),
      booking: { id: row.id, code: row.code, start: range.start, end: range.end },
      to: row.customer_email,
    });
  });

  return NextResponse.json({ status: "cancelled" });
}

