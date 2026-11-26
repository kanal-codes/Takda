import { getOpenIntervals } from "./intervals";
import type { Actor, BookingRules, OpeningWindow, TimeRange } from "./types";

const MINUTE = 60_000;
const DAY = 86_400_000;

export type RuleCode =
  | "INVALID_START"
  | "DURATION_INVALID"
  | "OUTSIDE_HOURS"
  | "BLACKOUT"
  | "PAST_SLOT"
  | "LEAD_TIME"
  | "BEYOND_MAX_ADVANCE";

export type ValidationResult =
  | { ok: true; end: Date; durationMinutes: number }
  | {
      ok: false;
      code: RuleCode;
      field: "start" | "durationMinutes";
      message: string;
    };

export interface ValidateInput {
  timezone: string;
  start: Date;
  durationMinutes?: number;
  /** If a service is chosen, its duration decides the length (FR-9). */
  serviceDurationMinutes?: number;
  windows: OpeningWindow[];
  blackouts: TimeRange[];
  rules: BookingRules;
  now: Date;
  actor?: Actor;
}

const MESSAGES: Record<RuleCode, string> = {
  INVALID_START: "That start time doesn't line up with the booking slots.",
  DURATION_INVALID: "That length isn't allowed for this venue.",
  OUTSIDE_HOURS: "That time is outside opening hours.",
  BLACKOUT: "That time isn't available (blocked by the venue).",
  PAST_SLOT: "That time has already passed.",
  LEAD_TIME: "That's too soon to book. Please pick a later time.",
  BEYOND_MAX_ADVANCE: "That's too far ahead to book yet.",
};

function fail(code: RuleCode): ValidationResult {
  return {
    ok: false,
    code,
    field: code === "DURATION_INVALID" ? "durationMinutes" : "start",
    message: MESSAGES[code],
  };
}

/**
 * Pure rule checks for a booking request, in the PRD's FR-8 order:
 * slot alignment, duration, opening hours, blackouts, lead time, max advance.
 * Overlap with other bookings is NOT checked here; the database exclusion
 * constraint owns that.
 */
export function validateBookingRange(input: ValidateInput): ValidationResult {
  const { timezone, start, windows, blackouts, rules, now } = input;
  const actor = input.actor ?? "customer";
  const slotMs = rules.slotMinutes * MINUTE;
  const startMs = start.getTime();
  const nowMs = now.getTime();

  // 1. Alignment: whole minutes, and on the slot grid of the window it starts in.
  if (Number.isNaN(startMs) || startMs % MINUTE !== 0) return fail("INVALID_START");
  const around = getOpenIntervals({ timezone, windows, from: start, to: start });
  const containing = around.find(
    (iv) => iv.start.getTime() <= startMs && startMs < iv.end.getTime()
  );
  if (containing && (startMs - containing.anchor.getTime()) % slotMs !== 0) {
    return fail("INVALID_START");
  }

  // 2. Duration
  let duration: number;
  if (input.serviceDurationMinutes !== undefined) {
    if (
      input.durationMinutes !== undefined &&
      input.durationMinutes !== input.serviceDurationMinutes
    ) {
      return fail("DURATION_INVALID");
    }
    duration = input.serviceDurationMinutes;
  } else {
    const d = input.durationMinutes;
    if (
      d === undefined ||
      !Number.isInteger(d) ||
      d % rules.slotMinutes !== 0 ||
      d < rules.minDurationMinutes ||
      d > rules.maxDurationMinutes
    ) {
      return fail("DURATION_INVALID");
    }
    duration = d;
  }
  const endMs = startMs + duration * MINUTE;

  // 3. Opening hours: the whole range inside one open interval
  const end = new Date(endMs);
  const intervals = getOpenIntervals({ timezone, windows, from: start, to: end });
  if (!intervals.some((iv) => iv.start.getTime() <= startMs && endMs <= iv.end.getTime())) {
    return fail("OUTSIDE_HOURS");
  }

  // 4. Blackouts
  if (blackouts.some((b) => startMs < b.end.getTime() && b.start.getTime() < endMs)) {
    return fail("BLACKOUT");
  }

  // 5. Past / lead time (staff may book a slot that has started but not ended)
  if (endMs <= nowMs) return fail("PAST_SLOT");
  if (actor === "customer" && startMs < nowMs + rules.leadMinutes * MINUTE) {
    return fail("LEAD_TIME");
  }

  // 6. Max advance
  if (startMs > nowMs + rules.maxAdvanceDays * DAY) return fail("BEYOND_MAX_ADVANCE");

  return { ok: true, end, durationMinutes: duration };
}
