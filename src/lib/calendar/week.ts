import { addDays, utcToLocalDate, zonedTimeToUtc, type LocalDate } from "../availability/tz";
import type { SlotState } from "../availability/types";
import { dateKey } from "./format";

const MINUTE = 60_000;

export interface ApiSlot {
  start: string;
  end: string;
  state: SlotState;
}

export interface CalSlot {
  start: Date;
  end: Date;
  state: SlotState;
  /* Minutes after local midnight of the column the slot sits in. */
  startMin: number;
  endMin: number;
}

export interface ClosedGap {
  startMin: number;
  endMin: number;
}

export interface DayColumn {
  key: string;
  date: LocalDate;
  slots: CalSlot[];
  closed: ClosedGap[];
}

export interface WeekGrid {
  days: DayColumn[];
  gridStart: number;
  gridEnd: number;
  ticks: number[];
  hasSlots: boolean;
}

export function toCalSlots(slots: ApiSlot[], timezone: string): CalSlot[] {
  return slots
    .map((s) => {
      const start = new Date(s.start);
      const end = new Date(s.end);
      const midnight = zonedTimeToUtc(utcToLocalDate(start, timezone), 0, timezone);
      const startMin = Math.round((start.getTime() - midnight.getTime()) / MINUTE);
      const endMin = startMin + Math.round((end.getTime() - start.getTime()) / MINUTE);
      return { start, end, state: s.state, startMin, endMin };
    })
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

/*
 * Lays the slots of one week into day columns. A slot belongs to the column
 * of its local start date, so the part of an overnight window after midnight
 * continues in the next day's column. Gaps between slots are closed hours.
 */
export function buildWeek(
  slots: ApiSlot[],
  timezone: string,
  from: LocalDate,
  slotMinutes: number,
  dayCount = 7
): WeekGrid {
  const cal = toCalSlots(slots, timezone);
  const days: DayColumn[] = [];
  for (let i = 0; i < dayCount; i++) {
    const date = addDays(from, i);
    days.push({ key: dateKey(date), date, slots: [], closed: [] });
  }
  const byKey = new Map(days.map((d) => [d.key, d]));

  for (const s of cal) {
    const col = byKey.get(dateKey(utcToLocalDate(s.start, timezone)));
    if (col) col.slots.push(s);
  }

  const placed = days.flatMap((d) => d.slots);
  if (placed.length === 0) {
    return { days, gridStart: 0, gridEnd: 0, ticks: [], hasSlots: false };
  }

  const gridStart = Math.min(...placed.map((s) => s.startMin));
  const gridEnd = Math.max(...placed.map((s) => s.endMin));

  for (const d of days) {
    let cursor = gridStart;
    for (const s of d.slots) {
      if (s.startMin > cursor) d.closed.push({ startMin: cursor, endMin: s.startMin });
      cursor = Math.max(cursor, s.endMin);
    }
    if (cursor < gridEnd) d.closed.push({ startMin: cursor, endMin: gridEnd });
  }

  const ticks: number[] = [];
  for (let m = gridStart; m < gridEnd; m += slotMinutes) ticks.push(m);

  return { days, gridStart, gridEnd, ticks, hasSlots: true };
}
