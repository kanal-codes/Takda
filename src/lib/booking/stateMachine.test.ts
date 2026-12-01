import { describe, expect, it } from "vitest";
import { applyStaffAction } from "./stateMachine";

const end = new Date("2026-12-04T10:00:00Z");
const before = new Date("2026-12-04T09:00:00Z");
const after = new Date("2026-12-04T10:00:00Z");

describe("staff transitions", () => {
  it("approves and declines only pending requests", () => {
    expect(applyStaffAction("pending", "approve", end, before)).toEqual({ ok: true, to: "confirmed" });
    expect(applyStaffAction("pending", "decline", end, before)).toEqual({ ok: true, to: "declined" });
    expect(applyStaffAction("confirmed", "approve", end, before).ok).toBe(false);
    expect(applyStaffAction("confirmed", "decline", end, before).ok).toBe(false);
  });

  it("lets staff cancel pending and confirmed bookings at any time", () => {
    expect(applyStaffAction("pending", "cancel", end, before)).toEqual({ ok: true, to: "cancelled" });
    expect(applyStaffAction("confirmed", "cancel", end, before)).toEqual({ ok: true, to: "cancelled" });
    expect(applyStaffAction("confirmed", "cancel", end, new Date("2026-12-05T00:00:00Z")).ok).toBe(true);
  });

  it("refuses to cancel anything already finished or released", () => {
    for (const s of ["checked_in", "completed", "cancelled", "declined", "no_show"] as const) {
      expect(applyStaffAction(s, "cancel", end, before).ok).toBe(false);
    }
  });

  it("marks no-show only for confirmed bookings, after they end", () => {
    expect(applyStaffAction("confirmed", "no_show", end, before).ok).toBe(false);
    expect(applyStaffAction("confirmed", "no_show", end, after)).toEqual({ ok: true, to: "no_show" });
    expect(applyStaffAction("pending", "no_show", end, after).ok).toBe(false);
    expect(applyStaffAction("checked_in", "no_show", end, after).ok).toBe(false);
  });
});
