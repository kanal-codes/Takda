import { describe, expect, it } from "vitest";
import { isHoneypotFilled, parseBookingInput } from "./input";

const RES = "3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b";

const valid = {
  businessSlug: "pickle-hub",
  resourceId: RES,
  start: "2026-12-04T10:00:00+08:00",
  durationMinutes: 60,
  customerName: "  Jun Reyes ",
  customerEmail: "  Jun@Example.COM ",
  honeypot: "",
};

describe("parseBookingInput", () => {
  it("accepts a valid customer booking and normalises it", () => {
    const r = parseBookingInput(valid, { staff: false });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.customerName).toBe("Jun Reyes");
      expect(r.value.customerEmail).toBe("jun@example.com");
      expect(r.value.start.toISOString()).toBe("2026-12-04T02:00:00.000Z");
    }
  });

  it("requires an email on the customer path", () => {
    const r = parseBookingInput({ ...valid, customerEmail: "" }, { staff: false });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.field).toBe("customerEmail");
  });

  it("lets staff book with a phone number and no email", () => {
    const r = parseBookingInput(
      { ...valid, customerEmail: undefined, customerPhone: "0917 123 4567" },
      { staff: true }
    );
    expect(r.ok).toBe(true);
  });

  it("requires staff to give a phone or an email", () => {
    const r = parseBookingInput({ ...valid, customerEmail: undefined }, { staff: true });
    expect(r.ok).toBe(false);
  });

  it("rejects a start time without a timezone", () => {
    const r = parseBookingInput({ ...valid, start: "2026-12-04T10:00:00" }, { staff: false });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.field).toBe("start");
  });

  it("rejects a malformed resource id, email and duration", () => {
    expect(parseBookingInput({ ...valid, resourceId: "nope" }, { staff: false }).ok).toBe(false);
    expect(parseBookingInput({ ...valid, customerEmail: "a@b" }, { staff: false }).ok).toBe(false);
    expect(parseBookingInput({ ...valid, durationMinutes: 45.5 }, { staff: false }).ok).toBe(false);
  });

  it("rejects non-object bodies", () => {
    expect(parseBookingInput(null, { staff: false }).ok).toBe(false);
    expect(parseBookingInput([], { staff: false }).ok).toBe(false);
  });
});

describe("isHoneypotFilled", () => {
  it("detects a filled honeypot only", () => {
    expect(isHoneypotFilled({ honeypot: "http://spam" })).toBe(true);
    expect(isHoneypotFilled({ honeypot: "   " })).toBe(false);
    expect(isHoneypotFilled({ honeypot: "" })).toBe(false);
    expect(isHoneypotFilled({})).toBe(false);
  });
});
