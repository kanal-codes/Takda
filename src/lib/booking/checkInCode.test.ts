import { describe, expect, it } from "vitest";
import { extractBookingCode, normalizeCode } from "./checkInCode";

describe("normalizeCode", () => {
  it("accepts a well-formed code in any case, with spaces or dashes", () => {
    expect(normalizeCode("7k3m9qxt")).toBe("7K3M9QXT");
    expect(normalizeCode(" 7K3M 9QXT ")).toBe("7K3M9QXT");
    expect(normalizeCode("7K3M-9QXT")).toBe("7K3M9QXT");
  });
  it("rejects the wrong length and letters the alphabet leaves out", () => {
    expect(normalizeCode("7K3M9QX")).toBeNull();
    expect(normalizeCode("7K3M9QXTT")).toBeNull();
    expect(normalizeCode("7K3M9QXI")).toBeNull();
    expect(normalizeCode("7K3M9QXU")).toBeNull();
    expect(normalizeCode("")).toBeNull();
  });
});

describe("extractBookingCode", () => {
  it("reads the code out of a scanned check-in URL", () => {
    expect(extractBookingCode("https://takda.example/checkin/7K3M9QXT")).toBe("7K3M9QXT");
    expect(extractBookingCode("http://localhost:3000/checkin/7k3m9qxt?x=1")).toBe("7K3M9QXT");
  });
  it("also accepts a bare code and refuses anything else", () => {
    expect(extractBookingCode("7K3M9QXT")).toBe("7K3M9QXT");
    expect(extractBookingCode("https://example.com/")).toBeNull();
    expect(extractBookingCode("hello")).toBeNull();
  });
});
