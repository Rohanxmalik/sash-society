import { describe, expect, test } from "vitest";
import { formatDateIndia, isoDateIndia } from "./dates";

describe("isoDateIndia", () => {
  test("gives the date in India as YYYY-MM-DD, for a date input", () => {
    expect(isoDateIndia(new Date("2026-11-03T00:00:00Z"))).toBe("2026-11-03");
    expect(isoDateIndia(new Date("2027-11-02T23:59:59+05:30"))).toBe("2027-11-02");
    // 20:00 UTC is already the next day in India.
    expect(isoDateIndia(new Date("2026-12-31T20:00:00Z"))).toBe("2027-01-01");
  });

  test("is empty without a date", () => {
    expect(isoDateIndia(null)).toBe("");
  });
});

describe("formatDateIndia", () => {
  test("writes the day, month and year", () => {
    expect(formatDateIndia(new Date("2026-11-03T00:00:00Z"))).toBe("3 November 2026");
  });
});
