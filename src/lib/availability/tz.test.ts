import { describe, expect, it } from "vitest";
import { addDays, parseTimeToMinutes, utcToLocalDate, weekdayOf, zonedTimeToUtc } from "./tz";

describe("timezone helpers", () => {
  it("converts Manila wall-clock time to UTC (UTC+8, no DST)", () => {
    // 07:00 Manila is 23:00 UTC the day before
    const d = zonedTimeToUtc({ year: 2026, month: 12, day: 4 }, 7 * 60, "Asia/Manila");
    expect(d.toISOString()).toBe("2026-12-03T23:00:00.000Z");
  });

  it("midnight in Manila belongs to the right local date", () => {
    // 16:00 UTC Friday is 00:00 Saturday in Manila
    const local = utcToLocalDate(new Date("2026-12-04T16:00:00Z"), "Asia/Manila");
    expect(local).toEqual({ year: 2026, month: 12, day: 5 });
  });

  it("handles a DST change (New York, spring forward on 2027-03-14)", () => {
    const before = zonedTimeToUtc({ year: 2027, month: 3, day: 13 }, 20 * 60, "America/New_York");
    const after = zonedTimeToUtc({ year: 2027, month: 3, day: 14 }, 20 * 60, "America/New_York");
    expect(before.toISOString()).toBe("2027-03-14T01:00:00.000Z"); // EST, UTC-5
    expect(after.toISOString()).toBe("2027-03-15T00:00:00.000Z"); // EDT, UTC-4
  });

  it("does basic calendar math", () => {
    expect(addDays({ year: 2026, month: 12, day: 31 }, 1)).toEqual({ year: 2027, month: 1, day: 1 });
    expect(weekdayOf({ year: 2026, month: 12, day: 4 })).toBe(5); // Friday
  });

  it("parses Postgres time strings", () => {
    expect(parseTimeToMinutes("20:00")).toBe(1200);
    expect(parseTimeToMinutes("02:30:00")).toBe(150);
  });
});
