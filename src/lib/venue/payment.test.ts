import { describe, expect, it } from "vitest";
import { readPaymentDetails, validatePaymentDetails } from "./payment";

const gcash = { method: "gcash", label: "ignored", accountName: "Liza Santos", accountNumber: "0917 123 4567" };

describe("validatePaymentDetails", () => {
  it("accepts an empty list (owner clears the details)", () => {
    expect(validatePaymentDetails({ methods: [], notes: "" })).toEqual({ ok: true, value: { methods: [], notes: "" } });
  });

  it("accepts GCash and drops the label it does not use", () => {
    const r = validatePaymentDetails({ methods: [gcash], notes: "  Send a screenshot.  " });
    expect(r).toEqual({
      ok: true,
      value: { methods: [{ method: "gcash", label: "", accountName: "Liza Santos", accountNumber: "0917 123 4567" }], notes: "Send a screenshot." },
    });
  });

  it("requires a bank name for bank transfers", () => {
    const r = validatePaymentDetails({ methods: [{ ...gcash, method: "bank", label: "" }], notes: "" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0].path).toBe("methods.0.label");
  });

  it("rejects an unknown method and odd characters in the number", () => {
    const a = validatePaymentDetails({ methods: [{ ...gcash, method: "paypal" }], notes: "" });
    expect(a.ok).toBe(false);
    const b = validatePaymentDetails({ methods: [{ ...gcash, accountNumber: "<script>" }], notes: "" });
    expect(b.ok).toBe(false);
    if (!b.ok) expect(b.errors[0].path).toBe("methods.0.accountNumber");
  });

  it("limits methods to 5 and notes to 500 characters", () => {
    const six = validatePaymentDetails({ methods: Array.from({ length: 6 }, () => gcash), notes: "" });
    expect(six.ok).toBe(false);
    const long = validatePaymentDetails({ methods: [], notes: "x".repeat(501) });
    expect(long.ok).toBe(false);
  });

  it("refuses a body without a methods list", () => {
    expect(validatePaymentDetails({ notes: "" }).ok).toBe(false);
    expect(validatePaymentDetails(null).ok).toBe(false);
  });
});

describe("readPaymentDetails", () => {
  it("falls back to empty on bad stored data", () => {
    expect(readPaymentDetails("nope", 5)).toEqual({ methods: [], notes: "" });
    expect(readPaymentDetails([{ method: "x" }], null)).toEqual({ methods: [], notes: "" });
  });
});
