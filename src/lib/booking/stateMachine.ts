export type BookingStatus =
  | "pending"
  | "confirmed"
  | "checked_in"
  | "completed"
  | "cancelled"
  | "declined"
  | "no_show";

export type StaffAction = "approve" | "decline" | "cancel" | "no_show";

export const STAFF_ACTIONS: StaffAction[] = ["approve", "decline", "cancel", "no_show"];

export type TransitionResult =
  | { ok: true; to: BookingStatus }
  | { ok: false; message: string };

/* Terminal states that release the slot (PRD 7.2.1). */
export const RELEASED: BookingStatus[] = ["cancelled", "declined", "no_show"];

/* Staff actions from the PRD 7.2.1 transition table. */
export function applyStaffAction(
  status: BookingStatus,
  action: StaffAction,
  end: Date,
  now: Date
): TransitionResult {
  switch (action) {
    case "approve":
      return status === "pending"
        ? { ok: true, to: "confirmed" }
        : { ok: false, message: "Only pending requests can be approved." };
    case "decline":
      return status === "pending"
        ? { ok: true, to: "declined" }
        : { ok: false, message: "Only pending requests can be declined." };
    case "cancel":
      return status === "pending" || status === "confirmed"
        ? { ok: true, to: "cancelled" }
        : { ok: false, message: "This booking can't be cancelled." };
    case "no_show":
      if (status !== "confirmed") {
        return { ok: false, message: "Only confirmed bookings can be marked as no-show." };
      }
      return now.getTime() >= end.getTime()
        ? { ok: true, to: "no_show" }
        : { ok: false, message: "You can mark a no-show after the booking ends." };
  }
}

/* Check-in opens this long before the booking starts (PRD QR-4). */
export const CHECKIN_EARLY_MINUTES = 30;

export type CheckInRefusal = "already_checked_in" | "cancelled" | "not_confirmed" | "too_early" | "ended";

export type CheckInResult =
  | { ok: true; to: "checked_in" }
  | { ok: false; reason: CheckInRefusal; message: string; opensAt?: Date };

/*
 * PRD QR-4: only confirmed bookings, from 30 minutes before the start until
 * the end. Every refusal says why, so the scanner can show a clear warning.
 */
export function checkInCheck(status: BookingStatus, start: Date, end: Date, now: Date): CheckInResult {
  switch (status) {
    case "confirmed":
      break;
    case "checked_in":
      return { ok: false, reason: "already_checked_in", message: "This booking is already checked in." };
    case "cancelled":
      return { ok: false, reason: "cancelled", message: "This booking was cancelled." };
    case "declined":
      return { ok: false, reason: "cancelled", message: "This request was declined." };
    case "no_show":
      return { ok: false, reason: "not_confirmed", message: "This booking was marked as a no-show." };
    case "pending":
      return { ok: false, reason: "not_confirmed", message: "This request hasn't been approved yet." };
    case "completed":
      return { ok: false, reason: "ended", message: "This booking has already finished." };
  }
  const opensAt = new Date(start.getTime() - CHECKIN_EARLY_MINUTES * 60_000);
  if (now.getTime() < opensAt.getTime()) {
    return {
      ok: false,
      reason: "too_early",
      message: `Too early to check in. Check-in opens ${CHECKIN_EARLY_MINUTES} minutes before the start.`,
      opensAt,
    };
  }
  if (now.getTime() >= end.getTime()) {
    return { ok: false, reason: "ended", message: "This booking has ended." };
  }
  return { ok: true, to: "checked_in" };
}
