import { asc, eq } from "drizzle-orm";
import type { AdminResult } from "@/backend/admin/members";
import { committeeLinks, profiles, user } from "@/backend/db/schema";
import type { Db } from "@/backend/db/types";
import { isCommitteePerson } from "@/shared/committees";
import { memberProfilePath, publicMemberIds } from "@/backend/profiles/public";
import { hasRealEmail } from "@/shared/no-email";
import type { LinkedProfile } from "./resolve";

export type CommitteeLink = {
  personId: string;
  userId: string;
  fullName: string;
  email: string | null;
};

export type LinkableMember = { id: string; fullName: string; email: string | null };

export type CommitteePhoto = { contentType: string; base64: string };

const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

const realEmail = (email: string) => (hasRealEmail(email) ? email : null);

export async function linkCommitteePerson(
  db: Db,
  personId: string,
  userId: string
): Promise<AdminResult> {
  if (!isCommitteePerson(personId)) {
    return { ok: false, message: "This committee member could not be found." };
  }

  const [member] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  if (!member) return { ok: false, message: "This member could not be found." };

  await db
    .insert(committeeLinks)
    .values({ personId, userId })
    .onConflictDoUpdate({
      target: committeeLinks.personId,
      set: { userId, linkedAt: new Date() },
    });
  return { ok: true, message: "Linked." };
}

export async function unlinkCommitteePerson(db: Db, personId: string): Promise<AdminResult> {
  await db.delete(committeeLinks).where(eq(committeeLinks.personId, personId));
  return { ok: true, message: "Unlinked." };
}

export async function listCommitteeLinks(db: Db): Promise<CommitteeLink[]> {
  const rows = await db
    .select({
      personId: committeeLinks.personId,
      userId: committeeLinks.userId,
      fullName: profiles.fullName,
      name: user.name,
      email: user.email,
    })
    .from(committeeLinks)
    .innerJoin(user, eq(user.id, committeeLinks.userId))
    .leftJoin(profiles, eq(profiles.userId, committeeLinks.userId))
    .orderBy(asc(committeeLinks.personId));

  return rows.map(({ personId, userId, fullName, name, email }) => ({
    personId,
    userId,
    fullName: fullName ?? name,
    email: realEmail(email),
  }));
}

export async function listLinkableMembers(db: Db): Promise<LinkableMember[]> {
  const rows = await db
    .select({ id: user.id, fullName: profiles.fullName, email: user.email })
    .from(profiles)
    .innerJoin(user, eq(user.id, profiles.userId))
    .orderBy(asc(profiles.fullName));

  return rows.map(({ id, fullName, email }) => ({ id, fullName, email: realEmail(email) }));
}

export async function isOnCommittee(db: Db, userId: string): Promise<boolean> {
  const [link] = await db
    .select({ personId: committeeLinks.personId })
    .from(committeeLinks)
    .where(eq(committeeLinks.userId, userId))
    .limit(1);
  return Boolean(link);
}

// Pairs rather than a Map, so the result can be kept in Next's data cache.
export async function loadLinkedProfiles(
  db: Db,
  now: Date
): Promise<[string, LinkedProfile][]> {
  const rows = await db
    .select({
      personId: committeeLinks.personId,
      userId: committeeLinks.userId,
      fullName: profiles.fullName,
      designation: profiles.designation,
      institution: profiles.institution,
      photo: profiles.photo,
      updatedAt: profiles.updatedAt,
    })
    .from(committeeLinks)
    .innerJoin(profiles, eq(profiles.userId, committeeLinks.userId))
    .orderBy(asc(committeeLinks.personId));

  const open = await publicMemberIds(db, [...new Set(rows.map(({ userId }) => userId))], now);
  return rows.map(({ personId, userId, photo, updatedAt, ...profile }) => [
    personId,
    {
      ...profile,
      photoVersion: photo ? updatedAt.getTime() : null,
      profileHref: open.has(userId) ? memberProfilePath(userId) : null,
    },
  ]);
}

export async function loadCommitteePhoto(db: Db, personId: string): Promise<CommitteePhoto | null> {
  if (!isCommitteePerson(personId)) return null;

  const [row] = await db
    .select({ photo: profiles.photo })
    .from(committeeLinks)
    .innerJoin(profiles, eq(profiles.userId, committeeLinks.userId))
    .where(eq(committeeLinks.personId, personId))
    .limit(1);

  const match = row?.photo?.match(DATA_URL);
  return match ? { contentType: match[1], base64: match[2] } : null;
}

// The address carries the profile's version, so a changed photo gets a new
// address and this one can be cached for good.
export function photoResponse(photo: CommitteePhoto | null): Response {
  if (!photo) return new Response("Not found", { status: 404 });

  return new Response(Buffer.from(photo.base64, "base64"), {
    headers: {
      "content-type": photo.contentType,
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
