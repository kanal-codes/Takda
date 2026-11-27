import { describe, expect, it } from "vitest";
import { formatRange, parseRange } from "./range";

describe("range helpers", () => {
  it("formats a half-open range literal", () => {
    expect(
      formatRange(new Date("2026-12-04T02:00:00.000Z"), new Date("2026-12-04T03:00:00.000Z"))
    ).toBe("[2026-12-04T02:00:00.000Z,2026-12-04T03:00:00.000Z)");
  });

  it("parses Postgres tstzrange output", () => {
    const r = parseRange('["2026-12-04 02:00:00+00","2026-12-04 03:00:00+00")');
    expect(r.start.toISOString()).toBe("2026-12-04T02:00:00.000Z");
    expect(r.end.toISOString()).toBe("2026-12-04T03:00:00.000Z");
  });

  it("respects non-UTC offsets and fractional seconds", () => {
    const r = parseRange('["2026-12-04 10:00:00+08","2026-12-04 11:30:15.5+08")');
    expect(r.start.toISOString()).toBe("2026-12-04T02:00:00.000Z");
    expect(r.end.toISOString()).toBe("2026-12-04T03:30:15.500Z");
  });

  it("round-trips through format and parse", () => {
    const a = new Date("2026-12-04T23:00:00.000Z");
    const b = new Date("2026-12-05T01:00:00.000Z");
    const r = parseRange(formatRange(a, b));
    expect(r.start.toISOString()).toBe(a.toISOString());
    expect(r.end.toISOString()).toBe(b.toISOString());
  });

  it("throws on garbage", () => {
    let threw = false;
    try {
      parseRange("not a range");
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  });
});
