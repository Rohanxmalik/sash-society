import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getResolvedCommittees } from "@/backend/committees/cached";
import { CommitteePage } from "@/frontend/components/committees/committee-page";
import { findCommittee } from "@/shared/committees";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const committee = findCommittee((await params).id);
  return committee
    ? { title: committee.title, description: `Meet the members of the SASS ${committee.title}.` }
    : {};
}

export default async function CommitteeRoutePage({ params }: Params) {
  const { id } = await params;
  if (!findCommittee(id)) notFound();

  // Runs per request, so `next build` does not need the database. The data
  // itself comes from Next's cache.
  await connection();
  const committee = (await getResolvedCommittees()).find((entry) => entry.id === id);
  if (!committee) notFound();

  return (
    <CommitteePage
      title={committee.title}
      subtitle={committee.subtitle}
      members={committee.members}
    />
  );
}
