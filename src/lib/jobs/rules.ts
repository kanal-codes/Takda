/* Pure rules for the scheduled jobs (PRD 7.8), so they are testable without a database. */

const MINUTE = 60_000;

/*
 * A reminder is due when the booking has not started yet and starts within
 * the venue's reminder window. 0 minutes turns reminders off. A run that was
 * missed is caught by the next one, because the window is "within N minutes",
 * not "exactly N minutes before".
 */
export function reminderDue(start: Date, now: Date, reminderMinutes: number): boolean {
  if (reminderMinutes <= 0) return false;
  const ms = start.getTime() - now.getTime();
  return ms > 0 && ms <= reminderMinutes * MINUTE;
}

/* The longest reminder window any venue can set (the schema allows 1440). */
export const MAX_REMINDER_MINUTES = 1440;

/* A pending request expires once its hold ran out (PRD 7.2.2). */
export function pendingExpired(expiresAt: Date | null, now: Date): boolean {
  return expiresAt !== null && expiresAt.getTime() <= now.getTime();
}
