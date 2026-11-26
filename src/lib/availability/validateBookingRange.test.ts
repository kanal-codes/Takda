import { describe, expect, it } from "vitest";
import { validateBookingRange } from "./validateBookingRange";
import { fri, m, rules } from "./testUtils";

const base = {
  timezone: "Asia/Manila",
  windows: [fri("08:00", "18:00")],
  blackouts: [],
  rules,
  now: m("2026-12-01T09:00:00"),
};

function code(r: ReturnType<typeof validateBookingRange>) {
  return r.ok ? "OK" : r.code;
}

describe("validateBookingRange", () => {
  it("accepts a valid booking and returns its end", () => {
    const r = validateBookingRange({
      ...base,
      start: m("2026-12-04T10:00:00"),
      durationMinutes: 120,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.end.toISOString()).toBe(m("2026-12-04T12:00:00").toISOString());
  });

  it("rejects a start that is off the slot grid", () => {
    const r = validateBookingRange({
      ...base,
      start: m("2026-12-04T10:30:00"),
      durationMinutes: 60,
    });
    expect(code(r)).toBe("INVALID_START");
  });

  it("anchors the grid to the opening time, not to midnight", () => {
    const r = validateBookingRange({
      ...base,
      windows: [fri("08:30", "18:00")],
      start: m("2026-12-04T09:30:00"),
      durationMinutes: 60,
    });
    expect(r.ok).toBe(true);
  });

  it("rejects durations that are not a slot multiple or outside min/max", () => {
    const at = m("2026-12-04T10:00:00");
    expect(code(validateBookingRange({ ...base, start: at, durationMinutes: 45 }))).toBe("DURATION_INVALID");
    expect(code(validateBookingRange({ ...base, start: at, durationMinutes: 300 }))).toBe("DURATION_INVALID");
    expect(code(validateBookingRange({ ...base, start: at }))).toBe("DURATION_INVALID");
  });

  it("uses the service duration when a service is chosen", () => {
    const r = validateBookingRange({
      ...base,
      start: m("2026-12-04T10:00:00"),
      serviceDurationMinutes: 90,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.durationMinutes).toBe(90);

    const mismatch = validateBookingRange({
      ...base,
      start: m("2026-12-04T10:00:00"),
      serviceDurationMinutes: 90,
      durationMinutes: 60,
    });
    expect(code(mismatch)).toBe("DURATION_INVALID");
  });

  it("rejects a range that runs past closing time or sits on a closed day", () => {
    expect(
      code(validateBookingRange({ ...base, start: m("2026-12-04T17:00:00"), durationMinutes: 120 }))
    ).toBe("OUTSIDE_HOURS");
    expect(
      code(validateBookingRange({ ...base, start: m("2026-12-05T10:00:00"), durationMinutes: 60 })) // Saturday
    ).toBe("OUTSIDE_HOURS");
  });

  it("accepts an overnight booking inside an overnight window", () => {
    const r = validateBookingRange({
      ...base,
      windows: [fri("20:00", "02:00", 1)],
      start: m("2026-12-04T23:00:00"),
      durationMinutes: 120,
    });
    expect(r.ok).toBe(true);
  });

  it("rejects a range that overlaps a blackout", () => {
    const r = validateBookingRange({
      ...base,
      blackouts: [{ start: m("2026-12-04T11:30:00"), end: m("2026-12-04T12:30:00") }],
      start: m("2026-12-04T10:00:00"),
      durationMinutes: 120,
    });
    expect(code(r)).toBe("BLACKOUT");
  });

  it("applies lead time to customers but not staff", () => {
    const common = {
      ...base,
      now: m("2026-12-04T09:30:00"),
      start: m("2026-12-04T10:00:00"),
      durationMinutes: 60,
    };
    expect(code(validateBookingRange({ ...common, actor: "customer" }))).toBe("LEAD_TIME");
    expect(code(validateBookingRange({ ...common, actor: "staff" }))).toBe("OK");
  });

  it("rejects a slot that already ended, for everyone", () => {
    const common = {
      ...base,
      now: m("2026-12-04T11:30:00"),
      start: m("2026-12-04T10:00:00"),
      durationMinutes: 60,
    };
    expect(code(validateBookingRange({ ...common, actor: "customer" }))).toBe("PAST_SLOT");
    expect(code(validateBookingRange({ ...common, actor: "staff" }))).toBe("PAST_SLOT");
  });

  it("rejects bookings beyond max advance", () => {
    const r = validateBookingRange({
      ...base,
      rules: { ...rules, maxAdvanceDays: 1 },
      start: m("2026-12-04T10:00:00"),
      durationMinutes: 60,
    });
    expect(code(r)).toBe("BEYOND_MAX_ADVANCE");
  });
});
