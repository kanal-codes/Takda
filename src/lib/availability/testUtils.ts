// Test helpers shared by the availability tests.
import type { BookingRules, OpeningWindow } from "./types";

/** Manila wall-clock time -> Date. e.g. m("2026-12-04T20:00:00") */
export const m = (local: string) => new Date(`${local}+08:00`);

export const iso = (d: Date) => d.toISOString();

export const rules: BookingRules = {
  slotMinutes: 60,
  minDurationMinutes: 60,
  maxDurationMinutes: 240,
  leadMinutes: 60,
  maxAdvanceDays: 30,
  bufferMinutes: 0,
};

/** A window on Friday (weekday 5). 2026-12-04 is a Friday. */
export const fri = (
  openTime: string,
  closeTime: string,
  closeDayOffset: 0 | 1 = 0
): OpeningWindow => ({ weekday: 5, openTime, closeTime, closeDayOffset });
