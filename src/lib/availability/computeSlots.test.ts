import { describe, expect, it } from "vitest";
import { computeSlots } from "./computeSlots";
import { fri, iso, m, rules } from "./testUtils";

const NOW = m("2026-12-01T09:00:00"); // a Tuesday, well before the Friday under test

const base = {
  timezone: "Asia/Manila",
  from: m("2026-12-04T00:00:00"),
  to: m("2026-12-05T00:00:00"),
  windows: [fri("08:00", "12:00")],
  blackouts: [],
  booked: [],
  rules,
  now: NOW,
};

const states = (slots: { state: string }[]) => slots.map((s) => s.state);
const starts = (slots: { start: Date }[]) => slots.map((s) => iso(s.start));

describe("computeSlots: basics", () => {
  it("emits one available slot per hour inside the window", () => {
    const slots = computeSlots(base);
    expect(starts(slots)).toEqual(
      ["08", "09", "10", "11"].map((h) => iso(m(`2026-12-04T${h}:00:00`)))
    );
    expect(states(slots)).toEqual(["available", "available", "available", "available"]);
  });

  it("emits nothing on a day with no window", () => {
    const slots = computeSlots({
      ...base,
      from: m("2026-12-05T00:00:00"), // Saturday
      to: m("2026-12-06T00:00:00"),
    });
    expect(slots).toEqual([]);
  });

  it("only returns slots that start inside [from, to)", () => {
    const slots = computeSlots({
      ...base,
      from: m("2026-12-04T09:00:00"),
      to: m("2026-12-04T11:00:00"),
    });
    expect(starts(slots)).toEqual([
      iso(m("2026-12-04T09:00:00")),
      iso(m("2026-12-04T10:00:00")),
    ]);
  });
});

describe("computeSlots: opening hours", () => {
  it("handles an overnight window (20:00 to 02:00)", () => {
    const slots = computeSlots({
      ...base,
      windows: [fri("20:00", "02:00", 1)],
      from: m("2026-12-04T00:00:00"),
      to: m("2026-12-06T00:00:00"),
    });
    expect(starts(slots)).toEqual(
      [
        "2026-12-04T20:00:00",
        "2026-12-04T21:00:00",
        "2026-12-04T22:00:00",
        "2026-12-04T23:00:00",
        "2026-12-05T00:00:00",
        "2026-12-05T01:00:00",
      ].map((t) => iso(m(t)))
    );
  });

  it("includes the after-midnight part of last night's window when the range starts after midnight", () => {
    const slots = computeSlots({
      ...base,
      windows: [fri("20:00", "02:00", 1)],
      from: m("2026-12-05T00:00:00"), // Saturday, no Saturday window
      to: m("2026-12-05T12:00:00"),
    });
    expect(starts(slots)).toEqual([
      iso(m("2026-12-05T00:00:00")),
      iso(m("2026-12-05T01:00:00")),
    ]);
  });

  it("supports split shifts (several windows on one weekday)", () => {
    const slots = computeSlots({
      ...base,
      windows: [fri("08:00", "12:00"), fri("14:00", "18:00")],
    });
    expect(slots).toHaveLength(8);
    expect(starts(slots)).not.toContain(iso(m("2026-12-04T12:00:00")));
    expect(starts(slots)).not.toContain(iso(m("2026-12-04T13:00:00")));
  });

  it("merges touching windows so a slot can cross the boundary", () => {
    const slots = computeSlots({
      ...base,
      rules: { ...rules, slotMinutes: 90 },
      windows: [fri("08:00", "12:00"), fri("12:00", "17:00")],
    });
    // 08:00, 09:30, 11:00 (crosses 12:00), 12:30, 14:00, 15:30 (ends 17:00)
    expect(starts(slots)).toEqual(
      ["08:00", "09:30", "11:00", "12:30", "14:00", "15:30"].map((t) =>
        iso(m(`2026-12-04T${t}:00`))
      )
    );
  });

  it("drops a slot that would run past closing time", () => {
    const slots = computeSlots({
      ...base,
      rules: { ...rules, slotMinutes: 90 },
      windows: [fri("08:00", "12:00")],
    });
    // 08:00, 09:30; the 11:00 slot would end at 12:30
    expect(slots).toHaveLength(2);
  });
});

describe("computeSlots: bookings and buffers", () => {
  it("marks a slot reserved when a booking covers it", () => {
    const slots = computeSlots({
      ...base,
      booked: [
        { start: m("2026-12-04T10:00:00"), end: m("2026-12-04T11:00:00"), bufferMinutes: 0 },
      ],
    });
    expect(states(slots)).toEqual(["available", "available", "reserved", "available"]);
  });

  it("marks every slot of a booking that spans midnight as reserved", () => {
    const slots = computeSlots({
      ...base,
      windows: [fri("20:00", "02:00", 1)],
      from: m("2026-12-04T00:00:00"),
      to: m("2026-12-06T00:00:00"),
      booked: [
        { start: m("2026-12-04T23:00:00"), end: m("2026-12-05T01:00:00"), bufferMinutes: 0 },
      ],
    });
    // 20, 21, 22, 23, 00, 01
    expect(states(slots)).toEqual([
      "available",
      "available",
      "available",
      "reserved",
      "reserved",
      "available",
    ]);
  });

  it("shows turnover on both sides of a booking when a buffer is set", () => {
    const slots = computeSlots({
      ...base,
      windows: [fri("08:00", "13:00")],
      rules: { ...rules, bufferMinutes: 30 },
      booked: [
        { start: m("2026-12-04T10:00:00"), end: m("2026-12-04T11:00:00"), bufferMinutes: 30 },
      ],
    });
    // 08 free, 09 turnover (its own buffer would hit the booking), 10 reserved,
    // 11 turnover (inside the buffer after the booking), 12 free
    expect(states(slots)).toEqual([
      "available",
      "turnover",
      "reserved",
      "turnover",
      "available",
    ]);
  });

  it("leaves neighbouring slots available when the buffer is 0", () => {
    const slots = computeSlots({
      ...base,
      booked: [
        { start: m("2026-12-04T10:00:00"), end: m("2026-12-04T11:00:00"), bufferMinutes: 0 },
      ],
    });
    expect(states(slots)[1]).toBe("available");
    expect(states(slots)[3]).toBe("available");
  });
});

describe("computeSlots: blackouts", () => {
  it("blocks every slot a blackout range touches, even partially", () => {
    const slots = computeSlots({
      ...base,
      blackouts: [{ start: m("2026-12-04T09:30:00"), end: m("2026-12-04T10:30:00") }],
    });
    expect(states(slots)).toEqual(["available", "blocked", "blocked", "available"]);
  });
});

describe("computeSlots: lead time and max advance", () => {
  const now = m("2026-12-04T09:30:00"); // Friday, mid-morning

  it("customers cannot book past slots or slots inside the lead time", () => {
    const slots = computeSlots({ ...base, now });
    // 08 ended, 09 started, 10 starts before 10:30 (now + 60 min), 11 ok
    expect(states(slots)).toEqual(["unavailable", "unavailable", "unavailable", "available"]);
  });

  it("staff skip lead time and may book a slot that has started but not ended", () => {
    const slots = computeSlots({ ...base, now, actor: "staff" });
    // 08 already ended; 09 started but not ended; 10, 11 fine
    expect(states(slots)).toEqual(["unavailable", "available", "available", "available"]);
  });

  it("blocks slots beyond max advance for everyone", () => {
    const slots = computeSlots({
      ...base,
      windows: [{ weekday: 6, openTime: "08:00", closeTime: "12:00", closeDayOffset: 0 }],
      from: m("2026-12-05T00:00:00"), // Saturday
      to: m("2026-12-06T00:00:00"),
      now: m("2026-12-04T09:00:00"),
      rules: { ...rules, maxAdvanceDays: 1 }, // horizon: Sat 09:00
      actor: "staff",
    });
    // 08:00 and 09:00 start at or before the horizon; 10:00, 11:00 do not
    expect(states(slots)).toEqual(["available", "available", "unavailable", "unavailable"]);
  });
});

describe("computeSlots: precedence", () => {
  it("shows blocked over reserved, and a reserved slot in the future as reserved", () => {
    const slots = computeSlots({
      ...base,
      blackouts: [{ start: m("2026-12-04T08:00:00"), end: m("2026-12-04T09:00:00") }],
      booked: [
        { start: m("2026-12-04T08:00:00"), end: m("2026-12-04T09:00:00"), bufferMinutes: 0 },
        { start: m("2026-12-04T10:00:00"), end: m("2026-12-04T11:00:00"), bufferMinutes: 0 },
      ],
    });
    expect(states(slots)).toEqual(["blocked", "available", "reserved", "available"]);
  });
});
