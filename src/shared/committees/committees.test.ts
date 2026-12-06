import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { advisoryCommittee } from "./advisory";
import { COMMITTEES, committeePeople, findCommittee, isCommitteePerson } from "./index";
import { internationalCommittee } from "./international";
import { managingCommittee } from "./managing";
import { nationalCommittee } from "./national";

describe("committees", () => {
  test.each(COMMITTEES.map((committee) => [committee.id, committee]))(
    "every %s photo exists",
    (_, committee) => {
      for (const member of committee.members) {
        if (!member.image) continue;
        expect(existsSync(path.join("public", member.image)), member.image).toBe(true);
      }
    }
  );

  test.each(COMMITTEES.map((committee) => [committee.id, committee]))(
    "every %s card has its own person id",
    (_, committee) => {
      const ids = committee.members.map(({ id }) => id);
      for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(new Set(ids).size).toBe(ids.length);
    }
  );

  test("a person on two committees has one id", () => {
    const kais = (members: typeof managingCommittee) =>
      members.find(({ name }) => name === "Prof. Shaikh Mohammad Kais")?.id;
    expect(kais(managingCommittee)).toBeDefined();
    expect(kais(managingCommittee)).toBe(kais(internationalCommittee));
  });

  test("lists the Managing Committee first, with roles as titles", () => {
    expect(COMMITTEES.map(({ id }) => id)).toEqual([
      "managing",
      "advisory",
      "international",
      "national",
      "regional",
    ]);
    expect(findCommittee("managing")?.titleIsRole).toBe(true);
    expect(findCommittee("national")?.titleIsRole).toBe(false);
    expect(findCommittee("nope")).toBeUndefined();
  });

  test("the Managing Committee lists its officers first", () => {
    expect(managingCommittee.slice(0, 3).map(({ name, title }) => [name, title])).toEqual([
      ["Prof. Shaikh Mohammad Kais", "President"],
      ["Prof. Bibhuti Bhushan Malik", "Secretary"],
      ["Prof. Dilip Khairnar", "Treasurer"],
    ]);
    expect(managingCommittee).toHaveLength(12);
  });

  test("Prof. S. Gurusamy is on the Advisory Committee with a photo", () => {
    const member = advisoryCommittee.find(({ name }) => name === "Prof. S. Gurusamy");
    expect(member?.image).toBeDefined();
  });

  test("Prof. B. B. Malik is shown as Vice-Chancellor of Rajendra University", () => {
    const malik = nationalCommittee.find(({ name }) => name === "Prof. Bibhuti Bhushan Malik");
    expect(malik?.title).toBe("Vice-Chancellor");
    expect(malik?.institution).toBe("Rajendra University, Balangir, Odisha");
  });

  test("committeePeople lists each person once with every committee they sit on", () => {
    const people = committeePeople();
    const kais = people.find(({ id }) => id === "kais");

    expect(kais?.committees).toEqual(["Managing", "International"]);
    expect(new Set(people.map(({ id }) => id)).size).toBe(people.length);
    expect(isCommitteePerson("kais")).toBe(true);
    expect(isCommitteePerson("someone-else")).toBe(false);
  });
});
