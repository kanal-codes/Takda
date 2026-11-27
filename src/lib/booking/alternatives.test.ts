import { describe, expect, it } from "vitest";
import { fri, m, rules } from "../availability/testUtils";
import { findAlternatives } from "./alternatives";
import type { Schedule } from "./alternatives";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const resources = [
  { id: A, name: "Court 1" },
  { id: B, name: "Court 2" },
];

const booked = (from: string, to: string, bufferMinutes = 0) => ({
  start: m(`2026-12-04T${from}:00`),
  end: m(`2026-12-04T${to}:00`),
  bufferMinutes,
});

function run(schedules: Record<string, Schedule>, extra: object = {}) {
  return findAlternatives({
    timezone: "Asia/Manila",
    requestedStart: m("2026-12-04T10:00:00"),
    durationMinutes: 60,
    requestedResourceId: A,
    resources,
    loadSchedule: async (id) => schedules[id],
    rules,
    now: m("2026-12-01T09:00:00"),
    actor: "customer",
    ...extra,
  });
}

const open = (to = "12:00") => ({ windows: [fri("08:00", to)], blackouts: [] });
const hours = (alts: { start: string }[]) =>
  alts.map((a) => new Date(a.start).getUTCHours() + 8); // Manila hour

describe("findAlternatives", () => {
  it("offers the nearest free times on the same resource first", async () => {
    const alts = await run({
      [A]: { ...open(), booked: [booked("10:00", "11:00")] },
      [B]: { ...open(), booked: [] },
    });
    expect(hours(alts)).toEqual([9, 11, 8]);
    expect(alts[0].resourceId).toBe(undefined);
  });

  it("falls back to other resources when the requested one is nearly full", async () => {
    const alts = await run({
      [A]: { ...open(), booked: [booked("09:00", "12:00")] },
      [B]: { ...open(), booked: [] },
    });
    // A: 08:00 only. Then B: 10:00 (exact time), 09:00
    expect(hours(alts)).toEqual([8, 10, 9]);
    expect(alts[0].resourceId).toBe(undefined);
    expect(alts[1].resourceId).toBe(B);
    expect(alts[1].resourceName).toBe("Court 2");
  });

  it("respects the turnover buffer around existing bookings", async () => {
    const alts = await run(
      {
        [A]: { ...open("14:00"), booked: [booked("10:00", "11:00", 30)] },
        [B]: { windows: [], blackouts: [], booked: [] },
      },
      { rules: { ...rules, bufferMinutes: 30 } }
    );
    // 09 and 11 collide with the buffer; 08, 12 and 13 are clear
    expect(hours(alts)).toEqual([8, 12, 13]);
  });

  it("only offers start times where the whole duration fits", async () => {
    const alts = await run(
      {
        [A]: { ...open(), booked: [booked("10:00", "11:00")] },
        [B]: { windows: [], blackouts: [], booked: [] },
      },
      { durationMinutes: 120 }
    );
    // 2-hour blocks inside 08-12 that avoid 10-11: only 08-10
    expect(hours(alts)).toEqual([8]);
    expect(alts[0].end).toBe(m("2026-12-04T10:00:00").toISOString());
  });

  it("offers nothing when no gap is long enough", async () => {
    const alts = await run(
      {
        [A]: { ...open(), booked: [booked("09:00", "10:00"), booked("11:00", "12:00")] },
        [B]: { windows: [], blackouts: [], booked: [] },
      },
      { durationMinutes: 120 }
    );
    expect(alts).toEqual([]);
  });

  it("returns nothing when the whole day is full", async () => {
    const full = { ...open(), booked: [booked("08:00", "12:00")] };
    expect(await run({ [A]: full, [B]: full })).toEqual([]);
  });

  it("never returns more than the limit", async () => {
    const alts = await run(
      { [A]: { ...open("18:00"), booked: [] }, [B]: { ...open("18:00"), booked: [] } },
      { limit: 2 }
    );
    expect(alts).toHaveLength(2);
  });
});
