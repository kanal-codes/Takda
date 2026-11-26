// Shared types for availability and booking-rule checks.
// All instants are JavaScript Dates (UTC under the hood); wall-clock times
// only appear in opening windows and are interpreted in the business timezone.

/**
 * What the UI paints. "closed" is not emitted by computeSlots: hours outside
 * the opening windows simply have no slot, and the calendar paints those
 * gaps as closed (use getOpenIntervals to know where they are).
 */
export type SlotState =
  | "available"
  | "reserved"
  | "turnover"
  | "closed"
  | "blocked"
  | "unavailable";

export interface Slot {
  start: Date;
  end: Date;
  state: SlotState;
}

/** One opening_hours row. weekday: 0 = Sunday ... 6 = Saturday. */
export interface OpeningWindow {
  weekday: number;
  openTime: string; // "HH:MM" or "HH:MM:SS" (Postgres time)
  closeTime: string;
  closeDayOffset: 0 | 1; // 1 = closes on the next calendar day (overnight)
}

export interface TimeRange {
  start: Date;
  end: Date;
}

/**
 * A booking that holds its slot: `during` is start/end, and the turnover
 * buffer (snapshotted on the booking) is added after the end.
 * Pass only bookings in statuses that hold the slot
 * (not cancelled, declined or no_show).
 */
export interface BookedRange {
  start: Date;
  end: Date;
  bufferMinutes: number;
}

export interface BookingRules {
  slotMinutes: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  leadMinutes: number;
  maxAdvanceDays: number;
  bufferMinutes: number;
}

/** Staff skip the lead-time rule and may book a slot that has started. */
export type Actor = "customer" | "staff";

export interface ComputeSlotsInput {
  timezone: string; // IANA, e.g. "Asia/Manila"
  from: Date; // inclusive
  to: Date; // exclusive
  windows: OpeningWindow[]; // already resolved for one resource
  blackouts: TimeRange[];
  booked: BookedRange[];
  rules: BookingRules;
  now: Date;
  actor?: Actor; // default "customer"
}
