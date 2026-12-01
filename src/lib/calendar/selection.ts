import type { CalSlot } from "./week";

const MINUTE = 60_000;

export interface Selection {
  start: Date;
  end: Date;
}

export type DurationMode =
  | { kind: "fixed"; minutes: number }
  | { kind: "flex"; minMinutes: number; maxMinutes: number };

export type PlanResult = { ok: true; selection: Selection } | { ok: false; message: string };

interface PlanInput {
  slots: CalSlot[];
  clicked: CalSlot;
  current: Selection | null;
  slotMinutes: number;
  mode: DurationMode;
}

/* True when `count` slots from index `from` touch end to start and are all available. */
function runIsFree(slots: CalSlot[], from: number, count: number): boolean {
  if (from < 0 || from + count > slots.length) return false;
  for (let i = from; i < from + count; i++) {
    if (slots[i].state !== "available") return false;
    if (i > from && slots[i].start.getTime() !== slots[i - 1].end.getTime()) return false;
  }
  return true;
}

function hours(minutes: number): string {
  const h = minutes / 60;
  return Number.isInteger(h) ? `${h} hour${h === 1 ? "" : "s"}` : `${minutes} minutes`;
}

/*
 * Decides what a tap on a slot means. Fixed length (a service): the tap picks
 * the start and the booking runs for the service length. Flexible length: the
 * first tap starts a booking of the minimum length, a later tap on the same
 * run extends or trims it, and anything else starts over at the tapped slot.
 */
export function planSelection(input: PlanInput): PlanResult {
  const { slots, clicked, current, slotMinutes, mode } = input;
  const idx = slots.findIndex((s) => s.start.getTime() === clicked.start.getTime());
  if (idx < 0 || clicked.state !== "available") {
    return { ok: false, message: "That time isn't available." };
  }

  if (mode.kind === "fixed") {
    const count = Math.ceil(mode.minutes / slotMinutes);
    if (!runIsFree(slots, idx, count)) {
      return {
        ok: false,
        message: `That time doesn't fit ${hours(mode.minutes)}. Try an earlier time or another day.`,
      };
    }
    const start = clicked.start;
    return { ok: true, selection: { start, end: new Date(start.getTime() + mode.minutes * MINUTE) } };
  }

  const minCount = Math.max(1, Math.ceil(mode.minMinutes / slotMinutes));
  const maxCount = Math.max(minCount, Math.floor(mode.maxMinutes / slotMinutes));

  if (current && clicked.start.getTime() > current.start.getTime()) {
    const startIdx = slots.findIndex((s) => s.start.getTime() === current.start.getTime());
    const count = Math.round((clicked.end.getTime() - current.start.getTime()) / (slotMinutes * MINUTE));
    if (startIdx >= 0 && count >= minCount && runIsFree(slots, startIdx, count)) {
      if (count > maxCount) {
        return { ok: false, message: `The longest booking is ${hours(mode.maxMinutes)}.` };
      }
      return { ok: true, selection: { start: current.start, end: clicked.end } };
    }
  }

  if (!runIsFree(slots, idx, minCount)) {
    return {
      ok: false,
      message: `Bookings here are at least ${hours(mode.minMinutes)}. That time doesn't fit.`,
    };
  }
  return {
    ok: true,
    selection: { start: clicked.start, end: slots[idx + minCount - 1].end },
  };
}

export function minutesOf(sel: Selection): number {
  return Math.round((sel.end.getTime() - sel.start.getTime()) / MINUTE);
}

export function overlapsSelection(slot: { start: Date; end: Date }, sel: Selection): boolean {
  return slot.start.getTime() < sel.end.getTime() && sel.start.getTime() < slot.end.getTime();
}
