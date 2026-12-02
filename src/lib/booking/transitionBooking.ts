import { NextResponse, after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendCancellation, sendRequestApproved, sendRequestDeclined } from "../notify/bookingMail";
import { parseRange } from "./range";
import { getBusinessById, isMemberOf } from "./schedule";
import { getSessionUserId } from "./session";
import {
  STAFF_ACTIONS,
  applyStaffAction,
  type BookingStatus,
  type StaffAction,
} from "./stateMachine";

function err(status: number, error: string, message: string, extra: object = {}) {
  return NextResponse.json({ error, message, ...extra }, { status });
}

/*
 * POST /api/bookings/[code]/transition: staff actions (PRD 8.2).
 * The route is keyed by booking code because Next requires one dynamic
 * segment name per path level; the code is unique.
 */
export async function handleTransition(request: Request, code: string): Promise<Response> {
  const userId = await getSessionUserId();
  if (!userId) return err(401, "UNAUTHENTICATED", "Please sign in.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err(400, "INVALID_BODY", "Request body must be valid JSON.");
  }
  const action = (body as { action?: unknown } | null)?.action;
  if (typeof action !== "string" || !STAFF_ACTIONS.includes(action as StaffAction)) {
    return err(422, "INVALID_INPUT", "Unknown action.", { field: "action" });
  }

  const admin = createAdminClient();
  const { data: row } = await admin
    .from("bookings")
    .select("id,business_id,resource_id,code,status,during,customer_email")
    .eq("code", code.toUpperCase())
    .maybeSingle();
  if (!row) return err(404, "NOT_FOUND", "We couldn't find that booking.");

  if (!(await isMemberOf(admin, row.business_id, userId))) {
    return err(403, "FORBIDDEN_NOT_MEMBER", "You don't have access to this venue.");
  }

  const range = parseRange(row.during);
  const now = new Date();
  const result = applyStaffAction(row.status as BookingStatus, action as StaffAction, range.end, now);
  if (!result.ok) return err(409, "INVALID_TRANSITION", result.message);

  const patch: Record<string, unknown> = { status: result.to };
  if (result.to === "cancelled") {
    patch.cancelled_at = now.toISOString();
    patch.cancelled_by = userId;
    patch.cancel_reason = "staff";
  }
  if (result.to === "confirmed") patch.expires_at = null;
  if (result.to !== "confirmed") patch.manage_token_hash = null;

  const { data: updated, error } = await admin
    .from("bookings")
    .update(patch)
    .eq("id", row.id)
    .eq("status", row.status)
    .select("id");
  if (error) {
    console.error("transition failed", error.code, error.message);
    return err(500, "INTERNAL", "Something went wrong. Please try again.");
  }
  if (!updated || updated.length === 0) {
    return err(409, "INVALID_TRANSITION", "This booking was just changed. Refresh and try again.");
  }

  const mailKinds: Record<string, typeof sendCancellation | undefined> = {
    cancelled: sendCancellation,
    confirmed: row.status === "pending" ? sendRequestApproved : undefined,
    declined: sendRequestDeclined,
  };
  const send = mailKinds[result.to];
  if (send && row.customer_email) {
    const business = await getBusinessById(admin, row.business_id);
    if (business) {
      after(async () => {
        const { data: res } = await admin.from("resources").select("name").eq("id", row.resource_id).maybeSingle();
        await send(admin, {
          business,
          resourceName: (res?.name as string | undefined) ?? "Booking",
          booking: { id: row.id, code: row.code, start: range.start, end: range.end },
          to: row.customer_email,
        });
      });
    }
  }

  return NextResponse.json({ status: result.to });
}
