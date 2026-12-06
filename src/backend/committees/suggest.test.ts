import { describe, expect, test } from "vitest";
import { suggestMember } from "./suggest";

const members = [
  { id: "u1", fullName: "Rajen Suntoo" },
  { id: "u2", fullName: "Bibhuti Bhushan Malik" },
  { id: "u3", fullName: "Dilip Ramdas Khairnar" },
  { id: "u4", fullName: "Swati Khairnar" },
];

describe("suggestMember", () => {
  test("matches the same name, ignoring titles, case and dots", () => {
    expect(suggestMember("Prof. Rajen Suntoo", members)).toBe("u1");
    expect(suggestMember("PROF RAJEN SUNTOO", members)).toBe("u1");
  });

  test("matches initials against a full first name", () => {
    expect(suggestMember("Prof. B.B. Malik", members)).toBe("u2");
    expect(suggestMember("Prof. Bibhuti Bhusan Malik", members)).toBe("u2");
  });

  test("matches a name written surname first", () => {
    expect(suggestMember("Prof. Khairnar Dilip Ramdas", members)).toBe("u3");
  });

  test("tells two people with one surname apart by first initial", () => {
    expect(suggestMember("Prof. Dilip Khairnar", members)).toBe("u3");
    expect(suggestMember("Dr. Swati D Khairnar", members)).toBe("u4");
  });

  test("suggests nobody when no one or more than one fits", () => {
    expect(suggestMember("Prof. Mahesh Shukla", members)).toBeNull();
    expect(suggestMember("Prof. Khairnar", members)).toBeNull();
  });
});
