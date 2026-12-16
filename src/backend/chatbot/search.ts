import type { Chunk } from "./knowledge";

// Plain BM25 over a few dozen chunks: fast, free and needs no outside service.
const K1 = 1.2;
const B = 0.75;
const TITLE_WEIGHT = 2;

const STOP_WORDS = new Set(
  ("a an and are as at be but by can could do does for from get got has have how i if in into is it its " +
    "me my of on or our please should so tell than that the their them then there these they this to " +
    "us was we what when where which who whom why will with would you your yours sass society hi hello")
    .split(" ")
);

// Words a visitor might use, mapped to words the site uses.
const SYNONYMS: Record<string, string[]> = {
  cost: ["fee", "price"],
  price: ["fee"],
  charge: ["fee"],
  much: ["fee", "price"],
  pay: ["payment"],
  signup: ["join"],
  become: ["join"],
  enrol: ["join"],
  apply: ["join"],
  article: ["paper"],
  manuscript: ["paper"],
  publish: ["paper", "journal"],
  seminar: ["conference"],
  meeting: ["conference"],
  president: ["committee"],
  secretary: ["committee"],
  treasurer: ["committee"],
  phone: ["contact"],
  call: ["contact"],
  mail: ["email", "contact"],
  forgot: ["password"],
  reset: ["password"],
  login: ["log"],
};

const stem = (word: string) => {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
};

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word))
    .map(stem);
}

const expand = (tokens: string[]) => [
  ...new Set(tokens.flatMap((token) => [token, ...(SYNONYMS[token] ?? []).map(stem)])),
];

type Indexed = { chunk: Chunk; terms: Map<string, number>; length: number };

const index = (chunk: Chunk): Indexed => {
  const words = [
    ...Array.from({ length: TITLE_WEIGHT }, () => tokenize(chunk.title)).flat(),
    ...tokenize(chunk.text),
    ...tokenize(chunk.tags ?? ""),
  ];
  const terms = new Map<string, number>();
  words.forEach((word) => terms.set(word, (terms.get(word) ?? 0) + 1));
  return { chunk, terms, length: words.length };
};

export type SearchResult = { chunk: Chunk; score: number };

export function searchKnowledge(query: string, chunks: Chunk[], limit = 4): SearchResult[] {
  const terms = expand(tokenize(query));
  if (terms.length === 0 || chunks.length === 0) return [];

  const docs = chunks.map(index);
  const averageLength = docs.reduce((sum, doc) => sum + doc.length, 0) / docs.length;
  const idf = (term: string) => {
    const containing = docs.filter((doc) => doc.terms.has(term)).length;
    return Math.log(1 + (docs.length - containing + 0.5) / (containing + 0.5));
  };
  const weights = new Map(terms.map((term) => [term, idf(term)]));

  return docs
    .map((doc) => ({
      chunk: doc.chunk,
      score: terms.reduce((sum, term) => {
        const frequency = doc.terms.get(term) ?? 0;
        if (frequency === 0) return sum;
        const norm = frequency + K1 * (1 - B + (B * doc.length) / averageLength);
        return sum + (weights.get(term) ?? 0) * ((frequency * (K1 + 1)) / norm);
      }, 0),
    }))
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
