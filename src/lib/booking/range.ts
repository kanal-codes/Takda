// Postgres tstzrange <-> JavaScript Dates.

/** Half-open range literal, as PostgREST/Postgres accept it. */
export function formatRange(start: Date, end: Date): string {
  return `[${start.toISOString()},${end.toISOString()})`;
}

function parsePgTimestamp(raw: string): Date {
  let t = raw.trim().replace(" ", "T");
  if (/[+-]\d{2}$/.test(t)) t += ":00"; // Postgres prints "+00"; JS wants "+00:00"
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) throw new Error(`Bad timestamp: ${raw}`);
  return d;
}

/** Parses Postgres output such as ["2026-12-04 02:00:00+00","2026-12-04 03:00:00+00"). */
export function parseRange(value: string): { start: Date; end: Date } {
  const m = /^[\[(]"?([^",]+)"?,"?([^",)\]]+)"?[)\]]$/.exec(value.trim());
  if (!m) throw new Error(`Bad range: ${value}`);
  return { start: parsePgTimestamp(m[1]), end: parsePgTimestamp(m[2]) };
}
