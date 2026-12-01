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
