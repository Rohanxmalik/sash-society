import type { CommitteeMember } from "@/shared/types";
import { advisoryCommittee } from "./advisory";
import { internationalCommittee } from "./international";
import { managingCommittee } from "./managing";
import { nationalCommittee } from "./national";
import { regionalCommittee } from "./regional";

export type Committee = {
  id: string;
  label: string;
  title: string;
  subtitle: string;
  // The card title is the person's role (President, Treasurer...) rather than
  // their designation, so a profile update does not replace it.
  titleIsRole: boolean;
  members: CommitteeMember[];
};

export const COMMITTEES: Committee[] = [
  {
    id: "managing",
    label: "Managing",
    title: "Managing Committee",
    subtitle: "The office-bearers and members who run the Society.",
    titleIsRole: true,
    members: managingCommittee,
  },
  {
    id: "advisory",
    label: "Advisory",
    title: "Advisory Committee",
    subtitle: "Distinguished academics guiding the strategic direction of SASS.",
    titleIsRole: false,
    members: advisoryCommittee,
  },
  {
    id: "international",
    label: "International",
    title: "International Committee",
    subtitle: "Scholars from around the world contributing to SASS's global reach.",
    titleIsRole: false,
    members: internationalCommittee,
  },
  {
    id: "national",
    label: "National",
    title: "National Committee",
    subtitle:
      "Leading sociologists from universities across India driving national engagement.",
    titleIsRole: false,
    members: nationalCommittee,
  },
  {
    id: "regional",
    label: "Regional",
    title: "Regional Committee",
    subtitle: "Regional representatives fostering local engagement and community building.",
    titleIsRole: false,
    members: regionalCommittee,
  },
];

export const findCommittee = (id: string) => COMMITTEES.find((committee) => committee.id === id);

export type CommitteePerson = { id: string; name: string; committees: string[] };

// One row per person, named as on their first card, for linking in /admin.
export function committeePeople(): CommitteePerson[] {
  const people = new Map<string, CommitteePerson>();
  for (const committee of COMMITTEES) {
    for (const member of committee.members) {
      const person = people.get(member.id);
      if (person) {
        people.set(member.id, { ...person, committees: [...person.committees, committee.label] });
      } else {
        people.set(member.id, { id: member.id, name: member.name, committees: [committee.label] });
      }
    }
  }
  return [...people.values()];
}

const PERSON_IDS = new Set(COMMITTEES.flatMap(({ members }) => members.map(({ id }) => id)));

export const isCommitteePerson = (id: string) => PERSON_IDS.has(id);
