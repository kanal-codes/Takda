import { describe, expect, it } from "vitest";
import { MAX_AGE_MS, MIN_SUBMIT_MS, checkFormToken, signFormToken } from "./formToken";

const SECRET = "test-secret";
const T0 = 1_800_000_000_000;

describe("form token", () => {
  it("accepts a token between the minimum and maximum age", () => {
    const t = signFormToken(T0, SECRET);
    expect(checkFormToken(t, T0 + MIN_SUBMIT_MS, SECRET)).toBe("ok");
    expect(checkFormToken(t, T0 + MAX_AGE_MS, SECRET)).toBe("ok");
  });

  it("rejects a submit that is too fast", () => {
    const t = signFormToken(T0, SECRET);
    expect(checkFormToken(t, T0 + MIN_SUBMIT_MS - 1, SECRET)).toBe("too_fast");
  });

  it("rejects an expired token", () => {
    const t = signFormToken(T0, SECRET);
    expect(checkFormToken(t, T0 + MAX_AGE_MS + 1, SECRET)).toBe("expired");
  });

  it("rejects tampered, foreign and malformed tokens", () => {
    const t = signFormToken(T0, SECRET);
    const [ts, sig] = t.split(".");
    expect(checkFormToken(`${Number(ts) - 10_000}.${sig}`, T0 + 10_000, SECRET)).toBe("invalid");
    expect(checkFormToken(t, T0 + 10_000, "other-secret")).toBe("invalid");
    expect(checkFormToken("garbage", T0 + 10_000, SECRET)).toBe("invalid");
    expect(checkFormToken(undefined, T0 + 10_000, SECRET)).toBe("invalid");
    expect(checkFormToken(42, T0 + 10_000, SECRET)).toBe("invalid");
  });

  it("rejects a token issued in the future", () => {
    const t = signFormToken(T0 + 60_000, SECRET);
    expect(checkFormToken(t, T0, SECRET)).toBe("invalid");
  });
});
