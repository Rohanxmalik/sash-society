import { describe, expect, test } from "vitest";
import type { Committee } from "@/shared/committees";
import { resolveCommittee, withTitle, type LinkedProfile } from "./resolve";

const committee = (titleIsRole: boolean): Committee => ({
  id: "test",
  label: "Test",
  title: "Test Committee",
  subtitle: "",
  titleIsRole,
  members: [
    {
      id: "suntoo",
      name: "Prof. Rajen Suntoo",
      title: titleIsRole ? "Treasurer" : "Senior Lecturer",
      institution: "University of Mauritius",
      image: "/images/committees/suntoo.jpg",
    },
    {
      id: "bedia",
      name: "Prof. Deendayal Bedia",
      title: "Managing Committee Member",
      institution: "Barkatullah University",
    },
  ],
});

const profile = (overrides: Partial<LinkedProfile> = {}): LinkedProfile => ({
  fullName: "Rajen Suntoo",
  designation: "Associate Professor",
  institution: "University of Mauritius, Reduit",
  photoVersion: null,
  ...overrides,
});

const suntooCard = (titleIsRole: boolean, linked: LinkedProfile) =>
  resolveCommittee(committee(titleIsRole), new Map([["suntoo", linked]]))[0];

describe("resolveCommittee", () => {
  test("leaves the cards of people who are not linked as they are", () => {
    expect(resolveCommittee(committee(false), new Map())).toEqual(committee(false).members);
  });

  test("shows the member's own designation and institution", () => {
    const card = suntooCard(false, profile());

    expect(card.title).toBe("Associate Professor");
    expect(card.institution).toBe("University of Mauritius, Reduit");
  });

  test("keeps a committee role and puts the designation with the institution", () => {
    const card = suntooCard(true, profile());

    expect(card.title).toBe("Treasurer");
    expect(card.institution).toBe("Associate Professor, University of Mauritius, Reduit");
  });

  test("keeps the card's details where the profile is blank or the default", () => {
    const blank = profile({ designation: "Member", institution: null });

    expect(suntooCard(false, blank)).toMatchObject({
      title: "Senior Lecturer",
      institution: "University of Mauritius",
    });
    expect(suntooCard(true, blank).institution).toBe("University of Mauritius");
  });

  test("shows the member's photo once they upload one, and the card's photo until then", () => {
    expect(suntooCard(false, profile({ photoVersion: 1700000000000 })).image).toBe(
      "/api/committees/photo/suntoo?v=1700000000000"
    );
    expect(suntooCard(false, profile()).image).toBe("/images/committees/suntoo.jpg");
  });

  test("uses the member's own name", () => {
    expect(suntooCard(false, profile({ fullName: "Rajen  Suntoo " })).name).toBe(
      "Prof. Rajen Suntoo"
    );
  });
});

describe("withTitle", () => {
  test("keeps the card's title when the member's name has none", () => {
    expect(withTitle("Rajen Suntoo", "Prof. Rajen Suntoo")).toBe("Prof. Rajen Suntoo");
  });

  test("uses the member's own title when they give one", () => {
    expect(withTitle("Dr. R. Suntoo", "Prof. Rajen Suntoo")).toBe("Dr. R. Suntoo");
    expect(withTitle("prof Rajen Suntoo", "Dr. Rajen Suntoo")).toBe("prof Rajen Suntoo");
  });

  test("adds nothing when the card has no title", () => {
    expect(withTitle("Suraj Gaikwad", "Suraj Gaikwad")).toBe("Suraj Gaikwad");
  });
});
