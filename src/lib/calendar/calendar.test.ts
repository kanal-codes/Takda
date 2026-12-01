import { describe, expect, it } from "vitest";
import { formatClock, formatDuration, formatMinutes, formatTimeRange } from "./format";
import { planSelection, type DurationMode } from "./selection";
import { buildWeek, toCalSlots, type ApiSlot } from "./week";

const TZ = "Asia/Manila";

/* Manila is UTC+8, so 09:00 Manila is 01:00Z. */
function slot(day: string, hh: number, state: ApiSlot["state"] = "available", len = 1): ApiSlot {
  const start = new Date(`${day}T${String(hh).padStart(2, "0")}:00:00+08:00`);
  return {
    start: start.toISOString(),
    end: new Date(start.getTime() + len * 3_600_000).toISOString(),
    state,
  };
}

describe("formatting", () => {
  it("formats clock times in the business timezone", () => {
    expect(formatClock(new Date("2026-12-04T09:00:00+08:00"), TZ)).toBe("9 AM");
    expect(formatClock(new Date("2026-12-04T17:30:00+08:00"), TZ)).toBe("5:30 PM");
    expect(formatClock(new Date("2026-12-04T00:00:00+08:00"), TZ)).toBe("12 AM");
  });

  it("formats ranges with a shared or split meridiem", () => {
    const a = new Date("2026-12-04T16:00:00+08:00");
    const b = new Date("2026-12-04T17:00:00+08:00");
    expect(formatTimeRange(a, b, TZ)).toBe("4 to 5 PM");
    expect(
      formatTimeRange(new Date("2026-12-04T11:00:00+08:00"), new Date("2026-12-04T13:00:00+08:00"), TZ)
    ).toBe("11 AM to 1 PM");
  });

  it("formats minutes after midnight for the time axis", () => {
    expect(formatMinutes(0)).toBe("12 AM");
    expect(formatMinutes(540)).toBe("9 AM");
    expect(formatMinutes(720)).toBe("12 PM");
    expect(formatMinutes(1050)).toBe("5:30 PM");
  });

  it("formats durations", () => {
    expect(formatDuration(30)).toBe("30 min");
    expect(formatDuration(60)).toBe("1 hour");
    expect(formatDuration(120)).toBe("2 hours");
    expect(formatDuration(90)).toBe("1 h 30 min");
  });
});

describe("buildWeek", () => {
  const from = { year: 2026, month: 12, day: 4 };

  it("places slots in day columns and fills the gaps as closed", () => {
    const grid = buildWeek(
      [slot("2026-12-04", 9), slot("2026-12-04", 10), slot("2026-12-04", 13), slot("2026-12-05", 9)],
      TZ,
      from,
      60
    );
    expect(grid.days).toHaveLength(7);
    expect(grid.gridStart).toBe(540);
    expect(grid.gridEnd).toBe(840);
    expect(grid.days[0].slots).toHaveLength(3);
    expect(grid.days[0].closed).toEqual([{ startMin: 660, endMin: 780 }]);
    expect(grid.days[1].closed).toEqual([{ startMin: 600, endMin: 840 }]);
    expect(grid.days[2].closed).toEqual([{ startMin: 540, endMin: 840 }]);
    expect(grid.ticks).toEqual([540, 600, 660, 720, 780]);
  });

  it("continues an overnight window in the next day's column", () => {
    const grid = buildWeek(
      [slot("2026-12-04", 22), slot("2026-12-04", 23), slot("2026-12-05", 0), slot("2026-12-05", 1)],
      TZ,
      from,
      60
    );
    expect(grid.days[0].slots.map((s) => s.startMin)).toEqual([1320, 1380]);
    expect(grid.days[1].slots.map((s) => s.startMin)).toEqual([0, 60]);
  });

  it("anchors rows to an off-the-hour opening time", () => {
    const start = new Date("2026-12-04T08:30:00+08:00");
    const grid = buildWeek(
      [{ start: start.toISOString(), end: new Date(start.getTime() + 3_600_000).toISOString(), state: "available" }],
      TZ,
      from,
      60
    );
    expect(grid.gridStart).toBe(510);
    expect(grid.gridEnd).toBe(570);
  });

  it("reports a week with no slots", () => {
    const grid = buildWeek([], TZ, from, 60);
    expect(grid.hasSlots).toBe(false);
    expect(grid.days).toHaveLength(7);
  });
});

describe("planSelection", () => {
  const day = "2026-12-04";
  const api = [
    slot(day, 9),
    slot(day, 10),
    slot(day, 11),
    slot(day, 12, "reserved"),
    slot(day, 13),
    slot(day, 14),
    slot(day, 15),
    slot(day, 16),
    slot(day, 17),
    slot(day, 18),
  ];
  const slots = toCalSlots(api, TZ);
  const at = (h: number) => slots.find((s) => s.startMin === h * 60)!;
  const flex = (min: number, max: number): DurationMode => ({
    kind: "flex",
    minMinutes: min,
    maxMinutes: max,
  });

  it("fixed length: runs for the service length when the run is free", () => {
    const r = planSelection({
      slots,
      clicked: at(9),
      current: null,
      slotMinutes: 60,
      mode: { kind: "fixed", minutes: 120 },
    });
    expect(r.ok && r.selection.end.getTime() - r.selection.start.getTime()).toBe(2 * 3_600_000);
  });

  it("fixed length: refuses a run that crosses a reserved slot", () => {
    const r = planSelection({
      slots,
      clicked: at(11),
      current: null,
      slotMinutes: 60,
      mode: { kind: "fixed", minutes: 120 },
    });
    expect(r.ok).toBe(false);
  });

  it("fixed length: a 30 minute service keeps its exact end inside a 60 minute slot", () => {
    const r = planSelection({
      slots,
      clicked: at(9),
      current: null,
      slotMinutes: 60,
      mode: { kind: "fixed", minutes: 30 },
    });
    expect(r.ok && r.selection.end.getTime() - r.selection.start.getTime()).toBe(30 * 60_000);
  });

  it("flex: first tap picks the minimum length", () => {
    const r = planSelection({ slots, clicked: at(13), current: null, slotMinutes: 60, mode: flex(60, 240) });
    expect(r.ok && r.selection.end.getTime()).toBe(at(13).end.getTime());
  });

  it("flex: a later tap on the same run extends the booking", () => {
    const first = planSelection({ slots, clicked: at(13), current: null, slotMinutes: 60, mode: flex(60, 240) });
    if (!first.ok) throw new Error("setup");
    const r = planSelection({
      slots,
      clicked: at(15),
      current: first.selection,
      slotMinutes: 60,
      mode: flex(60, 240),
    });
    expect(r.ok && r.selection.start.getTime()).toBe(at(13).start.getTime());
    expect(r.ok && r.selection.end.getTime()).toBe(at(15).end.getTime());
  });

  it("flex: refuses to extend past the maximum and keeps the selection", () => {
    const first = planSelection({ slots, clicked: at(13), current: null, slotMinutes: 60, mode: flex(60, 120) });
    if (!first.ok) throw new Error("setup");
    const r = planSelection({
      slots,
      clicked: at(16),
      current: first.selection,
      slotMinutes: 60,
      mode: flex(60, 120),
    });
    expect(r.ok).toBe(false);
  });

  it("flex: tapping across a reserved slot starts over at the tapped slot", () => {
    const first = planSelection({ slots, clicked: at(10), current: null, slotMinutes: 60, mode: flex(60, 240) });
    if (!first.ok) throw new Error("setup");
    const r = planSelection({
      slots,
      clicked: at(14),
      current: first.selection,
      slotMinutes: 60,
      mode: flex(60, 240),
    });
    expect(r.ok && r.selection.start.getTime()).toBe(at(14).start.getTime());
  });

  it("flex: tapping an earlier slot starts over", () => {
    const first = planSelection({ slots, clicked: at(15), current: null, slotMinutes: 60, mode: flex(60, 240) });
    if (!first.ok) throw new Error("setup");
    const r = planSelection({
      slots,
      clicked: at(13),
      current: first.selection,
      slotMinutes: 60,
      mode: flex(60, 240),
    });
    expect(r.ok && r.selection.start.getTime()).toBe(at(13).start.getTime());
    expect(r.ok && r.selection.end.getTime()).toBe(at(13).end.getTime());
  });

  it("flex: respects a two slot minimum", () => {
    const r = planSelection({ slots, clicked: at(11), current: null, slotMinutes: 60, mode: flex(120, 240) });
    expect(r.ok).toBe(false);
    const ok = planSelection({ slots, clicked: at(13), current: null, slotMinutes: 60, mode: flex(120, 240) });
    expect(ok.ok && ok.selection.end.getTime()).toBe(at(14).end.getTime());
  });

  it("refuses a slot that is not available", () => {
    const r = planSelection({ slots, clicked: at(12), current: null, slotMinutes: 60, mode: flex(60, 240) });
    expect(r.ok).toBe(false);
  });
});
