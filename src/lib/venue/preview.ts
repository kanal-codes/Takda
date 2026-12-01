import { computeSlots } from "../availability";
import { addDays, utcToLocalDate, zonedTimeToUtc } from "../availability/tz";
import type { OpeningWindow } from "../availability/types";
import type { ApiSlot } from "../calendar/week";
import { DEFAULT_TIMEZONE, isOvernight, type VenueConfig } from "./config";

/* A week of customer-view slots for a draft, with no bookings or blackouts. */
export function previewSlots(config: VenueConfig, resourceIndex: number, now: Date): ApiSlot[] {
  const resource = config.resources[resourceIndex];
  const week = resource?.hours ?? config.hours;
  const windows: OpeningWindow[] = [];
  week.forEach((day, weekday) => {
    for (const w of day) {
      windows.push({
        weekday,
        openTime: w.open,
        closeTime: w.close,
        closeDayOffset: isOvernight(w) ? 1 : 0,
      });
    }
  });

  const today = utcToLocalDate(now, DEFAULT_TIMEZONE);
  const slots = computeSlots({
    timezone: DEFAULT_TIMEZONE,
    from: zonedTimeToUtc(today, 0, DEFAULT_TIMEZONE),
    to: zonedTimeToUtc(addDays(today, 7), 0, DEFAULT_TIMEZONE),
    windows,
    blackouts: [],
    booked: [],
    rules: {
      slotMinutes: config.rules.slotMinutes,
      minDurationMinutes: config.rules.minDurationMinutes,
      maxDurationMinutes: config.rules.maxDurationMinutes,
      leadMinutes: config.rules.leadMinutes,
      maxAdvanceDays: config.rules.maxAdvanceDays,
      bufferMinutes: config.rules.bufferMinutes,
    },
    now,
  });
  return slots.map((s) => ({ start: s.start.toISOString(), end: s.end.toISOString(), state: s.state }));
}
