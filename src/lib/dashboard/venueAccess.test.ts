import { describe, expect, it } from "vitest";
import { mayCreateVenue } from "./venueAccess";

describe("mayCreateVenue", () => {
  it("allows an existing owner", () => {
    expect(mayCreateVenue({}, true)).toBe(true);
  });
  it("allows an account flagged in app_metadata", () => {
    expect(mayCreateVenue({ can_create_venue: true }, false)).toBe(true);
  });
  it("refuses an ordinary account", () => {
    expect(mayCreateVenue({}, false)).toBe(false);
    expect(mayCreateVenue(undefined, false)).toBe(false);
    expect(mayCreateVenue(null, false)).toBe(false);
  });
  it("needs the flag to be exactly true", () => {
    expect(mayCreateVenue({ can_create_venue: "true" }, false)).toBe(false);
    expect(mayCreateVenue({ can_create_venue: 1 }, false)).toBe(false);
  });
});
