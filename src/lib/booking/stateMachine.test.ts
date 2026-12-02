import { describe, expect, it } from "vitest";
import { applyStaffAction, checkInCheck } from "./stateMachine";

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

describe("check-in rules (QR-4)", () => {
  const start = new Date("2026-12-04T09:00:00Z");
  const stop = new Date("2026-12-04T10:00:00Z");
  const at = (iso: string) => new Date(iso);

  it("opens 30 minutes before the start and stays open until the end", () => {
    expect(checkInCheck("confirmed", start, stop, at("2026-12-04T08:30:00Z"))).toEqual({ ok: true, to: "checked_in" });
    expect(checkInCheck("confirmed", start, stop, at("2026-12-04T09:00:00Z")).ok).toBe(true);
    expect(checkInCheck("confirmed", start, stop, at("2026-12-04T09:59:59Z")).ok).toBe(true);
  });

  it("refuses too early and says when it opens", () => {
    const r = checkInCheck("confirmed", start, stop, at("2026-12-04T08:29:59Z"));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe("too_early");
      expect(r.opensAt?.toISOString()).toBe("2026-12-04T08:30:00.000Z");
    }
  });

  it("refuses once the booking has ended", () => {
    const r = checkInCheck("confirmed", start, stop, stop);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("ended");
  });

  it("gives a specific reason for every status that is not confirmed", () => {
    const now = at("2026-12-04T09:10:00Z");
    const reason = (s: Parameters<typeof checkInCheck>[0]) => {
      const r = checkInCheck(s, start, stop, now);
      return r.ok ? "ok" : r.reason;
    };
    expect(reason("checked_in")).toBe("already_checked_in");
    expect(reason("cancelled")).toBe("cancelled");
    expect(reason("declined")).toBe("cancelled");
    expect(reason("pending")).toBe("not_confirmed");
    expect(reason("no_show")).toBe("not_confirmed");
    expect(reason("completed")).toBe("ended");
  });
});
