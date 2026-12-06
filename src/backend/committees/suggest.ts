export type MemberName = { id: string; fullName: string };

const TITLES = new Set(["prof", "dr", "prin", "mr", "mrs", "ms", "hon"]);

const words = (name: string) =>
  name
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((word) => word && !TITLES.has(word));

const sameWords = (a: string[], b: string[]) =>
  a.length === b.length && [...a].sort().join(" ") === [...b].sort().join(" ");

const sameSurnameAndInitial = (a: string[], b: string[]) =>
  a.length > 1 && b.length > 1 && a.at(-1) === b.at(-1) && a[0][0] === b[0][0];

const onlyOne = (matches: MemberName[]) => (matches.length === 1 ? matches[0].id : null);

// The member most likely to be the person on a committee card, for the admin to
// confirm. Committee lists and the member list spell names differently
// ("B.B. Malik", "Khairnar Dilip Ramdas"), so an exact match is tried first,
// then surname and first initial. Two possible matches suggest nobody.
export function suggestMember(cardName: string, members: MemberName[]): string | null {
  const card = words(cardName);
  if (card.length === 0) return null;

  const exact = members.filter((member) => sameWords(words(member.fullName), card));
  if (exact.length > 0) return onlyOne(exact);

  return onlyOne(members.filter((member) => sameSurnameAndInitial(card, words(member.fullName))));
}
