import type { Committee } from "@/shared/committees";
import { DEFAULT_DESIGNATION } from "@/shared/plans";
import type { CommitteeMember } from "@/shared/types";

// What a linked member's own profile contributes to their committee cards.
export type LinkedProfile = {
  fullName: string;
  designation: string;
  institution: string | null;
  // When the profile last changed, so a new photo gets a new address and is
  // not served from a browser's cache. Null when there is no photo.
  photoVersion: number | null;
  // The member's profile page, while anyone may open it.
  profileHref?: string | null;
};

const TITLE = /^(prof|dr|prin|mr|mrs|ms|hon)\b\.?\s*/i;

const clean = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

export const committeePhotoUrl = (personId: string, version: number) =>
  `/api/committees/photo/${personId}?v=${version}`;

// Profiles are often saved without "Prof." or "Dr.", so the card's own title is
// kept in front unless the member wrote one.
export function withTitle(fullName: string, cardName: string): string {
  const name = clean(fullName);
  if (TITLE.test(name)) return name;
  const title = clean(cardName).match(TITLE)?.[0].trim();
  return title ? `${title} ${name}` : name;
}

function resolveMember(
  member: CommitteeMember,
  linked: LinkedProfile,
  titleIsRole: boolean
): CommitteeMember {
  const designation = clean(linked.designation);
  const ownDesignation = designation === DEFAULT_DESIGNATION ? "" : designation;
  const ownInstitution = clean(linked.institution);
  const name = clean(linked.fullName) ? withTitle(linked.fullName, member.name) : member.name;
  const image =
    linked.photoVersion === null ? member.image : committeePhotoUrl(member.id, linked.photoVersion);
  const profileHref = linked.profileHref ?? undefined;

  if (titleIsRole) {
    const line = [ownDesignation, ownInstitution].filter(Boolean).join(", ");
    return { ...member, name, image, profileHref, institution: line || member.institution };
  }
  return {
    ...member,
    name,
    image,
    profileHref,
    title: ownDesignation || member.title,
    institution: ownInstitution || member.institution,
  };
}

// Cards of linked members show their own profile; everyone else's card stays as
// written in the committee lists.
export function resolveCommittee(
  committee: Committee,
  linked: ReadonlyMap<string, LinkedProfile>
): CommitteeMember[] {
  return committee.members.map((member) => {
    const profile = linked.get(member.id);
    return profile ? resolveMember(member, profile, committee.titleIsRole) : member;
  });
}
