import { describe, expect, test } from "vitest";
import {
  COUNTRIES,
  DEFAULT_COUNTRY,
  findCountry,
  joinPhone,
  splitPhone,
} from "./countries";

describe("COUNTRIES", () => {
  test("lists South Asia first, starting with India", () => {
    expect(COUNTRIES.slice(0, 8).map((country) => country.code)).toEqual([
      "IN",
      "BD",
      "NP",
      "LK",
      "PK",
      "BT",
      "MV",
      "AF",
    ]);
  });

  test("has one entry per country code, each with a dial code", () => {
    const codes = COUNTRIES.map((country) => country.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const country of COUNTRIES) {
      expect(country.dial).toMatch(/^\+[0-9]{1,4}$/);
    }
  });

  test("finds a country by its code", () => {
    expect(findCountry("MU")).toMatchObject({ name: "Mauritius", dial: "+230" });
    expect(findCountry("XX")).toBeUndefined();
  });
});

describe("splitPhone", () => {
  test("reads the country from the dial code", () => {
    expect(splitPhone("+91 98765 43210")).toEqual({ country: "IN", number: "98765 43210" });
    expect(splitPhone("+880 1712 345678")).toEqual({ country: "BD", number: "1712 345678" });
    expect(splitPhone("+230 5123 4567")).toEqual({ country: "MU", number: "5123 4567" });
  });

  test("reads a dial code written without a space", () => {
    expect(splitPhone("+919876543210")).toEqual({ country: "IN", number: "9876543210" });
  });

  test("picks the first country sharing a dial code", () => {
    expect(splitPhone("+1 202 555 0143").country).toBe("US");
  });

  test("treats a number without a dial code as Indian", () => {
    expect(splitPhone("9876543210")).toEqual({ country: DEFAULT_COUNTRY, number: "9876543210" });
    expect(splitPhone("")).toEqual({ country: DEFAULT_COUNTRY, number: "" });
  });
});

describe("joinPhone", () => {
  test("puts the dial code in front of the number", () => {
    expect(joinPhone("IN", "98765 43210")).toBe("+91 98765 43210");
    expect(joinPhone("NP", " 9801234567 ")).toBe("+977 9801234567");
  });

  test("drops a leading trunk zero", () => {
    expect(joinPhone("GB", "07700 900123")).toBe("+44 7700 900123");
  });

  test("keeps a number already written with its own dial code", () => {
    expect(joinPhone("IN", "+44 7700 900123")).toBe("+44 7700 900123");
  });

  test("is empty without a number, so the form asks for one", () => {
    expect(joinPhone("IN", "  ")).toBe("");
  });

  test("round-trips with splitPhone", () => {
    const { country, number } = splitPhone("+94 71 234 5678");
    expect(joinPhone(country, number)).toBe("+94 71 234 5678");
  });
});
