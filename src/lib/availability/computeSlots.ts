import { getOpenIntervals } from "./intervals";
import type { ComputeSlotsInput, Slot, SlotState } from "./types";

const MINUTE = 60_000;
const DAY = 86_400_000;

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Pure availability calculation: no database, no clock, no I/O.
 *
 * Emits one slot per slotMinutes inside the opening windows. Hours outside
 * the windows have no slot (the calendar paints them as closed).
 *
 * State precedence for a slot:
 *   blocked      overlaps a blackout range
 *   unavailable  already ended
 *   reserved     overlaps a booking's own time
 *   turnover     booking it would collide with a buffer (the gap after an
 *                existing booking, or the gap its own buffer would need
 *                before the next booking)
 *   unavailable  too soon (customers only) or beyond max advance
 *   available
 */
export function computeSlots(input: ComputeSlotsInput): Slot[] {
  const { timezone, from, to, windows, blackouts, booked, rules, now } = input;
  const actor = input.actor ?? "customer";

  const slotMs = rules.slotMinutes * MINUTE;
  const bufferMs = rules.bufferMinutes * MINUTE;
  const nowMs = now.getTime();
  const earliestMs = actor === "customer" ? nowMs + rules.leadMinutes * MINUTE : -Infinity;
  const horizonMs = nowMs + rules.maxAdvanceDays * DAY;

  const blackoutMs = blackouts.map((b) => [b.start.getTime(), b.end.getTime()]);
  const held = booked.map((b) => ({
    start: b.start.getTime(),
    end: b.end.getTime(),
    tailEnd: b.end.getTime() + b.bufferMinutes * MINUTE,
  }));

  const fromMs = from.getTime();
  const toMs = to.getTime();
  const slots: Slot[] = [];

  for (const iv of getOpenIntervals({ timezone, windows, from, to })) {
    for (let s = iv.anchor.getTime(); s + slotMs <= iv.end.getTime(); s += slotMs) {
      if (s >= toMs) break;
      if (s < fromMs) continue;
      const e = s + slotMs;

      let state: SlotState;
      if (blackoutMs.some(([bs, be]) => overlaps(s, e, bs, be))) {
        state = "blocked";
      } else if (e <= nowMs) {
        state = "unavailable";
      } else if (held.some((h) => overlaps(s, e, h.start, h.end))) {
        state = "reserved";
      } else if (held.some((h) => overlaps(s, e + bufferMs, h.start, h.tailEnd))) {
        state = "turnover";
      } else if (s < earliestMs || s > horizonMs) {
        state = "unavailable";
      } else {
        state = "available";
      }

      slots.push({ start: new Date(s), end: new Date(e), state });
    }
  }

  return slots;
}
