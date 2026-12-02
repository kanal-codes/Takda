import { describe, expect, it } from "vitest";
import { describeBlackout, blackoutRange } from "./blackout";
import {
  emptyWeek,
  rowsToWeek,
  slugify,
  validateVenueConfig,
  weekToRows,
  type VenueConfig,
} from "./config";
import { previewSlots } from "./preview";
import { TEMPLATES, draftFromTemplate } from "./templates";

const TZ = "Asia/Manila";

function valid(id = "court"): VenueConfig {
  return { ...draftFromTemplate(id), name: "Test Venue", slug: "test-venue" };
}

describe("slugify", () => {
  it("makes a safe web address", () => {
    expect(slugify("Ma'am Liza's Court!")).toBe("ma-am-liza-s-court");
    expect(slugify("  Café   Niño  ")).toBe("cafe-nino");
    expect(slugify("???")).toBe("");
    expect(slugify("a".repeat(60)).length).toBe(40);
  });
});

describe("templates", () => {
  it("every template validates once it has a name and slug", () => {
    for (const t of TEMPLATES) {
      const r = validateVenueConfig({ ...draftFromTemplate(t.id), name: "Test Venue", slug: "test-venue" });
      expect(r.ok, t.id).toBe(true);
    }
  });

  it("every template previews bookable slots", () => {
    const now = new Date("2026-12-01T00:00:00Z");
    for (const t of TEMPLATES) {
      const cfg = { ...draftFromTemplate(t.id), name: "Test Venue", slug: "test-venue" };
      const slots = previewSlots(cfg, 0, now);
      expect(slots.some((s) => s.state === "available"), t.id).toBe(true);
    }
  });

  it("the hall template has an overnight window", () => {
    const rows = weekToRows(draftFromTemplate("hall").hours);
    expect(rows.some((r) => r.close_day_offset === 1 && r.open_time === "20:00" && r.close_time === "02:00")).toBe(true);
  });

  it("drafts are independent copies", () => {
    const a = draftFromTemplate("court");
    a.hours[1][0].open = "10:00";
    a.resources[0].name = "Changed";
    expect(draftFromTemplate("court").hours[1][0].open).toBe("08:00");
    expect(draftFromTemplate("court").resources[0].name).toBe("Court 1");
  });
});

describe("hours conversion", () => {
  it("round-trips through database rows", () => {
    const week = draftFromTemplate("hall").hours;
    const rows = weekToRows(week).map((r) => ({ ...r, open_time: `${r.open_time}:00`, close_time: `${r.close_time}:00` }));
    expect(rowsToWeek(rows)).toEqual(week);
  });

  it("treats closing at midnight as overnight", () => {
    const w = emptyWeek();
    w[1] = [{ open: "08:00", close: "00:00" }];
    expect(weekToRows(w)[0].close_day_offset).toBe(1);
  });
});

describe("validateVenueConfig", () => {
  const errs = (cfg: unknown, opts?: { slugRequired?: boolean }) => {
    const r = validateVenueConfig(cfg, opts);
    return r.ok ? [] : r.errors.map((e) => e.path);
  };

  it("accepts a good config and trims text", () => {
    const r = validateVenueConfig({ ...valid(), name: "  Test Venue  " });
    expect(r.ok && r.value.name).toBe("Test Venue");
  });

  it("rejects a bad name and slug", () => {
    expect(errs({ ...valid(), name: "A" })).toContain("name");
    expect(errs({ ...valid(), slug: "Has Space" })).toContain("slug");
    expect(errs({ ...valid(), slug: "-lead" })).toContain("slug");
    expect(errs({ ...valid(), slug: "" }, { slugRequired: false })).not.toContain("slug");
  });

  it("requires whole-slot durations and min <= max", () => {
    const base = valid();
    expect(errs({ ...base, rules: { ...base.rules, minDurationMinutes: 45 } })).toContain("rules.minDurationMinutes");
    expect(errs({ ...base, rules: { ...base.rules, maxDurationMinutes: 90 } })).toContain("rules.maxDurationMinutes");
    expect(errs({ ...base, rules: { ...base.rules, minDurationMinutes: 240, maxDurationMinutes: 60 } })).toContain("rules.maxDurationMinutes");
  });

  it("rejects out-of-range and non-integer rules", () => {
    const base = valid();
    expect(errs({ ...base, rules: { ...base.rules, slotMinutes: 3 } })).toContain("rules.slotMinutes");
    expect(errs({ ...base, rules: { ...base.rules, bufferMinutes: 241 } })).toContain("rules.bufferMinutes");
    expect(errs({ ...base, rules: { ...base.rules, maxAdvanceDays: NaN } })).toContain("rules.maxAdvanceDays");
    expect(errs({ ...base, rules: { ...base.rules, leadMinutes: 1.5 } })).toContain("rules.leadMinutes");
  });

  it("checks opening hours", () => {
    const base = valid();
    const bad = (mutate: (w: VenueConfig["hours"]) => void) => {
      const hours = base.hours.map((d) => d.map((x) => ({ ...x })));
      mutate(hours);
      return errs({ ...base, hours });
    };
    expect(bad((w) => (w[1] = [{ open: "09:00", close: "09:00" }]))).toContain("hours.1");
    expect(bad((w) => (w[1] = [{ open: "9am", close: "17:00" }]))).toContain("hours.1");
    expect(bad((w) => (w[1] = [{ open: "08:00", close: "12:00" }, { open: "11:00", close: "15:00" }]))).toContain("hours.1");
    expect(bad((w) => (w[1] = [{ open: "20:00", close: "02:00" }, { open: "22:00", close: "23:00" }]))).toContain("hours.1");
    expect(bad((w) => (w[1] = [{ open: "08:00", close: "12:00" }, { open: "12:00", close: "15:00" }]))).not.toContain("hours.1");
    expect(errs({ ...base, hours: emptyWeek() })).toContain("hours");
    expect(errs({ ...base, hours: [[]] })).toContain("hours");
  });

  it("checks resources and services", () => {
    const base = valid("salon");
    expect(errs({ ...base, resources: [] })).toContain("resources");
    expect(errs({ ...base, resources: [{ name: "A", hours: null }, { name: "a", hours: null }] })).toContain("resources.1.name");
    expect(errs({ ...base, resources: [{ name: "A", hours: emptyWeek() }] })).toContain("resources.0.hours");
    expect(errs({ ...base, services: [{ name: "Cut", durationMinutes: 0, pricePhp: null }] })).toContain("services.0.durationMinutes");
    expect(errs({ ...base, services: [{ name: "Cut", durationMinutes: 30, pricePhp: -5 }] })).toContain("services.0.pricePhp");
    expect(errs({ ...base, services: [{ name: "", durationMinutes: 30, pricePhp: null }] })).toContain("services.0.name");
  });

  it("survives garbage input", () => {
    expect(validateVenueConfig(null).ok).toBe(false);
    expect(validateVenueConfig("x").ok).toBe(false);
    expect(validateVenueConfig({ resources: "no", services: 5, rules: [], hours: {} }).ok).toBe(false);
  });
});

describe("preview", () => {
  it("honours a resource's own hours", () => {
    const cfg = valid("salon");
    const own = emptyWeek();
    for (let d = 0; d < 7; d++) own[d] = [{ open: "13:00", close: "15:00" }];
    cfg.resources[1].hours = own;
    const now = new Date("2026-12-01T00:00:00Z");
    const first = previewSlots(cfg, 0, now);
    const second = previewSlots(cfg, 1, now);
    expect(second.length).toBeLessThan(first.length);
    expect(second.every((s) => new Date(s.start).getUTCHours() === 5 || new Date(s.start).getUTCHours() === 6 || new Date(s.start).getUTCHours() === 7)).toBe(true);
  });
});

describe("blackoutRange", () => {
  it("covers whole days inclusively", () => {
    const r = blackoutRange({ fromDate: "2026-12-24", toDate: "2026-12-25", allDay: true }, TZ);
    expect(r.ok && r.start.toISOString()).toBe("2026-12-23T16:00:00.000Z");
    expect(r.ok && r.end.toISOString()).toBe("2026-12-25T16:00:00.000Z");
  });

  it("handles a time range", () => {
    const r = blackoutRange({ fromDate: "2026-12-24", toDate: "2026-12-24", allDay: false, startTime: "13:00", endTime: "15:00" }, TZ);
    expect(r.ok && r.start.toISOString()).toBe("2026-12-24T05:00:00.000Z");
    expect(r.ok && r.end.toISOString()).toBe("2026-12-24T07:00:00.000Z");
  });

  it("rejects bad input", () => {
    expect(blackoutRange({ fromDate: "nope", toDate: "2026-12-24", allDay: true }, TZ).ok).toBe(false);
    expect(blackoutRange({ fromDate: "2026-02-30", toDate: "2026-03-01", allDay: true }, TZ).ok).toBe(false);
    expect(blackoutRange({ fromDate: "2026-12-25", toDate: "2026-12-24", allDay: true }, TZ).ok).toBe(false);
    expect(blackoutRange({ fromDate: "2026-12-24", toDate: "2026-12-24", allDay: false, startTime: "15:00", endTime: "13:00" }, TZ).ok).toBe(false);
    expect(blackoutRange({ fromDate: "2026-12-24", toDate: "2026-12-24", allDay: false }, TZ).ok).toBe(false);
    expect(blackoutRange({ fromDate: "2026-01-01", toDate: "2028-01-01", allDay: true }, TZ).ok).toBe(false);
  });

  it("describes ranges in plain words", () => {
    const day = blackoutRange({ fromDate: "2026-12-24", toDate: "2026-12-24", allDay: true }, TZ);
    const span = blackoutRange({ fromDate: "2026-12-24", toDate: "2026-12-26", allDay: true }, TZ);
    const part = blackoutRange({ fromDate: "2026-12-24", toDate: "2026-12-24", allDay: false, startTime: "13:00", endTime: "15:00" }, TZ);
    if (!day.ok || !span.ok || !part.ok) throw new Error("setup");
    expect(describeBlackout(day.start, day.end, TZ)).toBe("Thu, Dec 24 (all day)");
    expect(describeBlackout(span.start, span.end, TZ)).toBe("Thu, Dec 24 to Sat, Dec 26 (all day)");
    expect(describeBlackout(part.start, part.end, TZ)).toBe("Thu, Dec 24, 1 PM to 3 PM");
  });
});

describe("week 9 rules (approval mode and reminders)", () => {
  it("no template turns approval mode on, and every template has the default hold and reminder", () => {
    for (const t of TEMPLATES) {
      const r = draftFromTemplate(t.id).rules;
      expect(r.requireApproval, t.id).toBe(false);
      expect(r.pendingHoldHours, t.id).toBe(4);
      expect(r.reminderMinutes, t.id).toBe(60);
    }
  });

  it("fills the defaults when an older payload does not send them", () => {
    const cfg = valid();
    const { requireApproval: _a, pendingHoldHours: _h, reminderMinutes: _r, ...older } = cfg.rules;
    const r = validateVenueConfig({ ...cfg, rules: older });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.rules).toMatchObject({ requireApproval: false, pendingHoldHours: 4, reminderMinutes: 60 });
  });

  it("keeps approval mode on only when it is exactly true", () => {
    const on = validateVenueConfig({ ...valid(), rules: { ...valid().rules, requireApproval: true } });
    expect(on.ok && on.value.rules.requireApproval).toBe(true);
    const odd = validateVenueConfig({ ...valid(), rules: { ...valid().rules, requireApproval: "yes" as unknown as boolean } });
    expect(odd.ok && odd.value.rules.requireApproval).toBe(false);
  });

  it("bounds the hold (1 to 72 hours) and the reminder (0 to 1440 minutes)", () => {
    const errsFor = (rules: Partial<VenueConfig["rules"]>) => {
      const r = validateVenueConfig({ ...valid(), rules: { ...valid().rules, ...rules } });
      return r.ok ? [] : r.errors.map((e) => e.path);
    };
    expect(errsFor({ pendingHoldHours: 0 })).toContain("rules.pendingHoldHours");
    expect(errsFor({ pendingHoldHours: 73 })).toContain("rules.pendingHoldHours");
    expect(errsFor({ reminderMinutes: -1 })).toContain("rules.reminderMinutes");
    expect(errsFor({ reminderMinutes: 1441 })).toContain("rules.reminderMinutes");
    expect(errsFor({ reminderMinutes: 0 })).not.toContain("rules.reminderMinutes");
  });
});
