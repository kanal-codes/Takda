import type { LocalDate } from "../availability/tz";

const clockFormatters = new Map<string, Intl.DateTimeFormat>();

function clockParts(d: Date, timeZone: string) {
  let f = clockFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    clockFormatters.set(timeZone, f);
  }
  const parts = f.formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { hour: get("hour"), minute: get("minute"), period: get("dayPeriod").toUpperCase() };
}

/* "4 PM" or "4:30 PM" */
export function formatClock(d: Date, timeZone: string): string {
  const { hour, minute, period } = clockParts(d, timeZone);
  return `${hour}${minute === "00" ? "" : `:${minute}`} ${period}`;
}

/* "4 to 5 PM" or "11 AM to 1 PM" */
export function formatTimeRange(start: Date, end: Date, timeZone: string): string {
  const a = clockParts(start, timeZone);
  const b = clockParts(end, timeZone);
  const left = `${a.hour}${a.minute === "00" ? "" : `:${a.minute}`}`;
  const right = formatClock(end, timeZone);
  return a.period === b.period ? `${left} to ${right}` : `${left} ${a.period} to ${right}`;
}

function noonUtc(d: LocalDate): Date {
  return new Date(Date.UTC(d.year, d.month - 1, d.day, 12));
}

export function formatWeekday(d: LocalDate, style: "short" | "long" = "short"): string {
  return noonUtc(d).toLocaleDateString("en-US", { timeZone: "UTC", weekday: style });
}

export function formatMonthDay(d: LocalDate): string {
  return noonUtc(d).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
}

/* "Fri, Nov 27" */
export function formatDayLabel(d: LocalDate): string {
  return `${formatWeekday(d)}, ${formatMonthDay(d)}`;
}

export function dateKey(d: LocalDate): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.year}-${p(d.month)}-${p(d.day)}`;
}

export function parseDateKey(key: string): LocalDate {
  const [year, month, day] = key.split("-").map(Number);
  return { year, month, day };
}

/* "Manila" for Asia/Manila */
export function cityOf(timeZone: string): string {
  return (timeZone.split("/").pop() ?? timeZone).replace(/_/g, " ");
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return h === 1 ? "1 hour" : `${h} hours`;
  return `${h} h ${m} min`;
}

/* Minutes after midnight to "9 AM" or "5:30 PM". Used for the time axis. */
export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m === 0 ? "" : `:${String(m).padStart(2, "0")}`} ${h >= 12 ? "PM" : "AM"}`;
}
