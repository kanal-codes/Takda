import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeCode } from "./checkInCode";
import { rateLimit } from "./rateLimit";
import { parseRange } from "./range";
import { getBusinessById, isMemberOf } from "./schedule";
import { getSessionUserId } from "./session";
import { checkInCheck, type BookingStatus } from "./stateMachine";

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
}

async function loadByCode(admin: SupabaseClient, code: string): Promise<Row | null> {
  const { data } = await admin
    .from("bookings")
    .select("id,business_id,resource_id,code,status,during")
    .eq("code", code)
    .maybeSingle();
  return (data as Row | null) ?? null;
}

async function resourceName(admin: SupabaseClient, id: string): Promise<string> {
  const { data } = await admin.from("resources").select("name").eq("id", id).maybeSingle();
  return (data?.name as string | undefined) ?? "Booking";
}

/* The customer's name, for signed-in staff only. Never part of the public view. */
export async function getCustomerName(admin: SupabaseClient, code: string): Promise<string | null> {
  const { data } = await admin.from("bookings").select("customer_name").eq("code", code).maybeSingle();
  return (data?.customer_name as string | undefined) ?? null;
}

/*
 * What the public check-in page may show (PRD QR-2): venue, resource, time and
 * status only. No customer name, email, phone or notes.
 */
export async function loadCheckInView(admin: SupabaseClient, code: string) {
  const row = await loadByCode(admin, code);
  if (!row) return null;
  const [business, name] = await Promise.all([getBusinessById(admin, row.business_id), resourceName(admin, row.resource_id)]);
  if (!business) return null;
  const r = parseRange(row.during);
  return {
    businessId: row.business_id,
    businessName: business.name,
    resourceName: name,
    timezone: business.timezone,
    start: r.start,
    end: r.end,
    status: row.status as BookingStatus,
  };
}

/*
 * POST /api/checkin { code }: a signed-in member of the booking's venue marks
 * a confirmed booking as checked in (PRD QR-3 to QR-5). The QR only
 * identifies the booking; membership is what authorizes the check-in.
 */
export async function handleCheckIn(request: Request): Promise<Response> {
  const userId = await getSessionUserId();
  if (!userId) return err(401, "UNAUTHENTICATED", "Please sign in.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err(400, "INVALID_BODY", "Request body must be valid JSON.");
  }
  const raw = (body as { code?: unknown } | null)?.code;
  const code = typeof raw === "string" ? normalizeCode(raw) : null;
  if (!code) return err(422, "INVALID_INPUT", "That doesn't look like a booking code.", { field: "code" });

  const admin = createAdminClient();
  const limited = await rateLimit(admin, "checkin:code", code, 10, 60);
  if (!limited.allowed) {
    return err(429, "RATE_LIMITED", "Too many attempts for this booking. Wait a minute and try again.", {
      retryAfter: limited.retryAfter,
    });
  }

  const view = await loadCheckInView(admin, code);
  if (!view) return err(404, "NOT_FOUND", "We couldn't find that booking.");
  if (!(await isMemberOf(admin, view.businessId, userId))) {
    return err(403, "FORBIDDEN_NOT_MEMBER", "You don't have access to this venue.");
  }

  const customerName = await getCustomerName(admin, code);
  const summary = (status: string) => ({
    code,
    businessName: view.businessName,
    resourceName: view.resourceName,
    timezone: view.timezone,
    start: view.start.toISOString(),
    end: view.end.toISOString(),
    status,
    customerName,
  });
  const refuse = (check: Extract<ReturnType<typeof checkInCheck>, { ok: false }>, status: string) =>
    err(409, "INVALID_TRANSITION", check.message, {
      reason: check.reason,
      ...(check.opensAt ? { opensAt: check.opensAt.toISOString() } : {}),
      booking: summary(status),
    });

  const now = new Date();
  const check = checkInCheck(view.status, view.start, view.end, now);
  if (!check.ok) return refuse(check, view.status);

  const { data: updated, error } = await admin
    .from("bookings")
    .update({ status: "checked_in", checked_in_at: now.toISOString(), checked_in_by: userId })
    .eq("code", code)
    .eq("status", "confirmed")
    .select("id");
  if (error) {
    console.error("check-in failed", error.code, error.message);
    return err(500, "INTERNAL", "Something went wrong. Please try again.");
  }
  if (!updated || updated.length === 0) {
    // Someone else changed it between our read and our write (a double scan, a cancel).
    const fresh = await loadCheckInView(admin, code);
    if (fresh) {
      const again = checkInCheck(fresh.status, fresh.start, fresh.end, new Date());
      if (!again.ok) return refuse(again, fresh.status);
    }
    return err(409, "INVALID_TRANSITION", "This booking was just changed. Scan it again.", { reason: "not_confirmed" });
  }

  return NextResponse.json({ status: "checked_in", checkedInAt: now.toISOString(), booking: summary("checked_in") });
}
