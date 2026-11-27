import { computeSlots, validateBookingRange } from "../availability";
import type {
  Actor,
  BookedRange,
  BookingRules,
  OpeningWindow,
  TimeRange,
} from "../availability";
import { addDays, utcToLocalDate, zonedTimeToUtc } from "../availability/tz";

const MINUTE = 60_000;

export interface Schedule {
  windows: OpeningWindow[];
  blackouts: TimeRange[];
  booked: BookedRange[];
}

export interface Alternative {
  start: string; // ISO
  end: string; // ISO
  resourceId?: string; // present only when it differs from the requested resource
  resourceName?: string;
}

export interface FindAlternativesInput {
  timezone: string;
  requestedStart: Date;
  durationMinutes?: number;
  serviceDurationMinutes?: number;
  requestedResourceId: string;
  resources: { id: string; name: string }[]; // all active resources of the venue
  /** Loads opening windows, blackouts and held bookings for one resource and range. */
  loadSchedule: (resourceId: string, from: Date, to: Date) => Promise<Schedule>;
  rules: BookingRules;
  now: Date;
  actor: Actor;
  limit?: number;
}

/**
 * Up to `limit` (default 3) nearest free start times for the same duration,
 * on the same local day: the requested resource first, then the other ones.
 */
export async function findAlternatives(input: FindAlternativesInput): Promise<Alternative[]> {
  const { timezone, requestedStart, rules, now, actor } = input;
  const limit = input.limit ?? 3;
  const bufferMs = rules.bufferMinutes * MINUTE;

  const day = utcToLocalDate(requestedStart, timezone);
  const dayStart = zonedTimeToUtc(day, 0, timezone);
  const dayEnd = zonedTimeToUtc(addDays(day, 1), 0, timezone);

  const ordered = [
    ...input.resources.filter((r) => r.id === input.requestedResourceId),
    ...input.resources.filter((r) => r.id !== input.requestedResourceId),
  ];

  const picks: Alternative[] = [];
  for (const resource of ordered) {
    if (picks.length >= limit) break;

    const schedule = await input.loadSchedule(resource.id, dayStart, dayEnd);
    const slots = computeSlots({
      timezone,
      from: dayStart,
      to: dayEnd,
      windows: schedule.windows,
      blackouts: schedule.blackouts,
      booked: schedule.booked,
      rules,
      now,
      actor,
    });

    const fits: { start: Date; end: Date }[] = [];
    for (const slot of slots) {
      if (slot.state !== "available") continue;
      const check = validateBookingRange({
        timezone,
        start: slot.start,
        durationMinutes: input.durationMinutes,
        serviceDurationMinutes: input.serviceDurationMinutes,
        windows: schedule.windows,
        blackouts: schedule.blackouts,
        rules,
        now,
        actor,
      });
      if (!check.ok) continue;

      // The whole range plus its own buffer must clear every held range.
      const s = slot.start.getTime();
      const e = check.end.getTime();
      const clear = !schedule.booked.some(
        (b) =>
          s < b.end.getTime() + b.bufferMinutes * MINUTE && b.start.getTime() < e + bufferMs
      );
      if (clear) fits.push({ start: slot.start, end: check.end });
    }

    const target = requestedStart.getTime();
    fits.sort(
      (a, b) => Math.abs(a.start.getTime() - target) - Math.abs(b.start.getTime() - target)
    );

    const sameResource = resource.id === input.requestedResourceId;
    for (const f of fits) {
      if (picks.length >= limit) break;
      picks.push({
        start: f.start.toISOString(),
        end: f.end.toISOString(),
        ...(sameResource ? {} : { resourceId: resource.id, resourceName: resource.name }),
      });
    }
  }
  return picks;
}
