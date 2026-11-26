import type { OpeningWindow } from "./types";
import {
  addDays,
  compareDates,
  parseTimeToMinutes,
  utcToLocalDate,
  weekdayOf,
  zonedTimeToUtc,
} from "./tz";

export interface OpenInterval {
  start: Date;
  end: Date;
  /** Slots start here and step by slotMinutes (the earliest opening of a merged run). */
  anchor: Date;
}

/**
 * Turns weekday opening windows into concrete open intervals (UTC instants)
 * that may touch [from, to]. Looks one day back so an overnight window that
 * opened yesterday is included. Windows that overlap or touch are merged, so
 * a booking can run across a split-shift boundary.
 */
export function getOpenIntervals(args: {
  timezone: string;
  windows: OpeningWindow[];
  from: Date;
  to: Date;
}): OpenInterval[] {
  const { timezone, windows, from, to } = args;
  const first = addDays(utcToLocalDate(from, timezone), -1);
  const last = utcToLocalDate(to, timezone);

  const raw: { start: number; end: number }[] = [];
  for (let d = first; compareDates(d, last) <= 0; d = addDays(d, 1)) {
    const wd = weekdayOf(d);
    for (const w of windows) {
      if (w.weekday !== wd) continue;
      const start = zonedTimeToUtc(d, parseTimeToMinutes(w.openTime), timezone);
      const end = zonedTimeToUtc(
        addDays(d, w.closeDayOffset),
        parseTimeToMinutes(w.closeTime),
        timezone
      );
      if (end.getTime() > start.getTime()) {
        raw.push({ start: start.getTime(), end: end.getTime() });
      }
    }
  }

  raw.sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [];
  for (const r of raw) {
    const prev = merged[merged.length - 1];
    if (prev && r.start <= prev.end) prev.end = Math.max(prev.end, r.end);
    else merged.push({ ...r });
  }

  return merged.map((m) => ({
    start: new Date(m.start),
    end: new Date(m.end),
    anchor: new Date(m.start),
  }));
}
