import { addDays, utcToLocalDate, zonedTimeToUtc } from "../availability/tz";
import { dateKey, formatClock, formatDayLabel, parseDateKey } from "../calendar/format";
import { toMinutes } from "./config";

export interface BlackoutInput {
  fromDate: string;
  toDate: string;
  allDay: boolean;
  startTime?: string;
  endTime?: string;
}

export type BlackoutResult =
  | { ok: true; start: Date; end: Date }
  | { ok: false; field: string; message: string };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_DAYS = 366;

function validDate(key: unknown): boolean {
  if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const d = parseDateKey(key);
  const t = new Date(Date.UTC(d.year, d.month - 1, d.day));
  return t.getUTCFullYear() === d.year && t.getUTCMonth() === d.month - 1 && t.getUTCDate() === d.day;
}

/* All day: from the start of the first date to the end of the last date. */
export function blackoutRange(input: BlackoutInput, timezone: string): BlackoutResult {
  if (!validDate(input.fromDate)) return { ok: false, field: "fromDate", message: "Pick a start date." };
  if (!validDate(input.toDate)) return { ok: false, field: "toDate", message: "Pick an end date." };
  const from = parseDateKey(input.fromDate);
  const to = parseDateKey(input.toDate);

  let start: Date;
  let end: Date;
  if (input.allDay) {
    start = zonedTimeToUtc(from, 0, timezone);
    end = zonedTimeToUtc(addDays(to, 1), 0, timezone);
  } else {
    if (!TIME.test(input.startTime ?? "")) return { ok: false, field: "startTime", message: "Pick a start time." };
    if (!TIME.test(input.endTime ?? "")) return { ok: false, field: "endTime", message: "Pick an end time." };
    start = zonedTimeToUtc(from, toMinutes(input.startTime!), timezone);
    end = zonedTimeToUtc(to, toMinutes(input.endTime!), timezone);
  }

  if (end.getTime() <= start.getTime()) {
    return { ok: false, field: "toDate", message: "The end must be after the start." };
  }
  if (end.getTime() - start.getTime() > MAX_DAYS * 86_400_000) {
    return { ok: false, field: "toDate", message: "A closure can be at most one year." };
  }
  return { ok: true, start, end };
}

/* "Thu, Dec 24 (all day)", "Thu, Dec 24 to Sat, Dec 26 (all day)", "Thu, Dec 24, 1 to 3 PM". */
export function describeBlackout(start: Date, end: Date, timezone: string): string {
  const s = utcToLocalDate(start, timezone);
  const midnightStart = zonedTimeToUtc(s, 0, timezone).getTime() === start.getTime();
  const lastMoment = new Date(end.getTime() - 1);
  const e = utcToLocalDate(lastMoment, timezone);
  const midnightEnd = zonedTimeToUtc(addDays(e, 1), 0, timezone).getTime() === end.getTime();

  if (midnightStart && midnightEnd) {
    return dateKey(s) === dateKey(e)
      ? `${formatDayLabel(s)} (all day)`
      : `${formatDayLabel(s)} to ${formatDayLabel(e)} (all day)`;
  }
  const endDate = utcToLocalDate(end, timezone);
  if (dateKey(s) === dateKey(endDate)) {
    return `${formatDayLabel(s)}, ${formatClock(start, timezone)} to ${formatClock(end, timezone)}`;
  }
  return `${formatDayLabel(s)}, ${formatClock(start, timezone)} to ${formatDayLabel(endDate)}, ${formatClock(end, timezone)}`;
}
