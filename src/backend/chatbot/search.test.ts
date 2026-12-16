import { describe, expect, it } from "vitest";
import { buildKnowledge } from "./knowledge";
import { searchKnowledge, tokenize } from "./search";

const NOW = new Date("2026-12-16T10:00:00+05:30");
const knowledge = buildKnowledge(NOW);
const topId = (query: string) => searchKnowledge(query, knowledge)[0]?.chunk.id;

describe("tokenize", () => {
  it("lower-cases, drops stop words and trims simple endings", () => {
    expect(tokenize("How do I submit my Papers?")).toEqual(["submit", "paper"]);
  });
});

describe("buildKnowledge", () => {
  it("has a chunk for every membership plan with its price", () => {
    const student = knowledge.find((chunk) => chunk.id === "plan-student");
    expect(student?.text).toContain("₹500");
    expect(knowledge.filter((chunk) => chunk.id.startsWith("plan-")).length).toBe(8);
  });

  it("marks event registration options that have closed", () => {
    const mauritius = knowledge.find((chunk) => chunk.id === "event-mauritius-2027");
    expect(mauritius?.text).toMatch(/closed/i);
  });

  it("names the office-bearers of the Managing Committee", () => {
    const managing = knowledge.find((chunk) => chunk.id === "committee-managing");
    expect(managing?.text).toContain("President");
  });

  it("gives every chunk a site link", () => {
    expect(knowledge.every((chunk) => chunk.href.startsWith("/"))).toBe(true);
  });
});

describe("searchKnowledge", () => {
  it.each([
    ["how much is the student membership fee", "plan-student"],
    ["how can I submit a paper to the journal", "faq-journal-submit"],
    ["I forgot my password", "faq-login"],
    ["where is the Mauritius conference", "event-mauritius-2027"],
    ["who is the president of the society", "committee-managing"],
    ["how do I download my certificate", "faq-certificate"],
    ["what is your email address", "contact"],
    ["what are the membership fees", "plans-overview"],
  ])("finds the right answer for %s", (query, expected) => {
    expect(topId(query)).toBe(expected);
  });

  it("returns nothing for a question the site cannot answer", () => {
    expect(searchKnowledge("best pizza in rome", knowledge)).toEqual([]);
  });
});
