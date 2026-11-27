import { describe, expect, it } from "vitest";
import { generateBookingCode, generateManageToken, sha256Hex } from "./codes";

describe("booking codes", () => {
  it("are 8 characters from the Crockford alphabet (no I, L, O or U)", () => {
    for (let i = 0; i < 2000; i++) {
      const code = generateBookingCode();
      expect(code).toHaveLength(8);
      expect(/^[0-9A-HJKMNP-TV-Z]{8}$/.test(code)).toBe(true);
    }
  });

  it("are not repeated in a large sample", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 5000; i++) seen.add(generateBookingCode());
    expect(seen.size).toBe(5000);
  });
});

describe("manage tokens", () => {
  it("are 32 random bytes, URL-safe", () => {
    const t = generateManageToken();
    expect(t).toHaveLength(43);
    expect(/^[A-Za-z0-9_-]+$/.test(t)).toBe(true);
    expect(generateManageToken() === t).toBe(false);
  });

  it("hash with SHA-256 (known test vector)", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });
});
