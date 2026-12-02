import { describe, expect, it } from "vitest";
import { pendingExpired, reminderDue } from "./rules";

const now = new Date("2026-12-04T10:00:00Z");
const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000);

describe("reminderDue", () => {
  it("is due inside the window and not before it", () => {
    expect(reminderDue(at(60), now, 60)).toBe(true);
    expect(reminderDue(at(30), now, 60)).toBe(true);
    expect(reminderDue(at(61), now, 60)).toBe(false);
  });
  it("catches a booking that a missed run left inside the window", () => {
    expect(reminderDue(at(5), now, 60)).toBe(true);
  });
  it("is never due once the booking has started", () => {
    expect(reminderDue(at(0), now, 60)).toBe(false);
    expect(reminderDue(at(-10), now, 60)).toBe(false);
  });
  it("is off when the window is 0", () => {
    expect(reminderDue(at(10), now, 0)).toBe(false);
  });
});

describe("pendingExpired", () => {
  it("expires at the hold time, not before", () => {
    expect(pendingExpired(at(-1), now)).toBe(true);
    expect(pendingExpired(at(0), now)).toBe(true);
    expect(pendingExpired(at(1), now)).toBe(false);
  });
  it("never expires without a hold time", () => {
    expect(pendingExpired(null, now)).toBe(false);
  });
});
