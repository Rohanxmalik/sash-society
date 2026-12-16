import { and, countDistinct, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { memberships, profiles, user } from "@/backend/db/schema";
import type { Db } from "@/backend/db/types";
import { hasRealEmail } from "@/shared/no-email";

// What anyone may see about a member: never the phone, and the email only when
// the member chose to show it (the page then shows it to logged-in visitors only).
export type PublicProfile = {
  userId: string;
  fullName: string;
  designation: string;
  institution: string | null;
  country: string | null;
  bio: string | null;
  researchInterests: string | null;
  education: string | null;
  experience: string | null;
  publications: string | null;
  website: string | null;
  linkedin: string | null;
  twitter: string | null;
  scholar: string | null;
  email: string | null;
  planSlug: string;
  memberSince: Date | null;
  photoVersion: number | null;
};

export type MemberPhoto = { contentType: string; base64: string };

const PHOTO_DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

// When the profile last changed, so a new photo gets a new address. Null when
// there is no photo, without reading the photo itself.
const photoVersion = sql<number | null>`case when ${profiles.photo} is null then null else (extract(epoch from ${profiles.updatedAt}) * 1000)::bigint end`;

// An active, unexpired membership of a member who is in the directory and not banned.
const isPublic = (now: Date) =>
  and(
    eq(memberships.status, "active"),
    or(isNull(memberships.expiresAt), gt(memberships.expiresAt, now)),
    eq(profiles.showInDirectory, true),
    or(isNull(user.banned), eq(user.banned, false))
  );

const toVersion = (value: number | string | null) => (value === null ? null : Number(value));

export async function listDirectory(db: Db, now: Date) {
  const rows = await db
    .select({
      userId: profiles.userId,
      fullName: profiles.fullName,
      designation: profiles.designation,
      institution: profiles.institution,
      country: profiles.country,
      planSlug: memberships.planSlug,
      photoVersion,
    })
    .from(memberships)
    .innerJoin(profiles, eq(profiles.userId, memberships.userId))
    .innerJoin(user, eq(user.id, memberships.userId))
    .where(isPublic(now))
    .orderBy(profiles.fullName, desc(memberships.createdAt));

  return rows.map((row) => ({ ...row, photoVersion: toVersion(row.photoVersion) }));
}

export async function findPublicProfile(
  db: Db,
  userId: string,
  now: Date
): Promise<PublicProfile | null> {
  const [row] = await db
    .select({
      userId: profiles.userId,
      fullName: profiles.fullName,
      designation: profiles.designation,
      institution: profiles.institution,
      country: profiles.country,
      bio: profiles.bio,
      researchInterests: profiles.researchInterests,
      education: profiles.education,
      experience: profiles.experience,
      publications: profiles.publications,
      website: profiles.website,
      linkedin: profiles.linkedin,
      twitter: profiles.twitter,
      scholar: profiles.scholar,
      showEmail: profiles.showEmail,
      email: user.email,
      planSlug: memberships.planSlug,
      memberSince: memberships.startsAt,
      photoVersion,
    })
    .from(profiles)
    .innerJoin(user, eq(user.id, profiles.userId))
    .innerJoin(memberships, eq(memberships.userId, profiles.userId))
    .where(and(eq(profiles.userId, userId), isPublic(now)))
    .orderBy(desc(memberships.createdAt))
    .limit(1);
  if (!row) return null;

  const { showEmail, email, photoVersion: version, ...profile } = row;
  return {
    ...profile,
    email: showEmail && hasRealEmail(email) ? email : null,
    photoVersion: toVersion(version),
  };
}

export async function loadPublicPhoto(
  db: Db,
  userId: string,
  now: Date
): Promise<MemberPhoto | null> {
  const [row] = await db
    .select({ photo: profiles.photo })
    .from(profiles)
    .innerJoin(user, eq(user.id, profiles.userId))
    .innerJoin(memberships, eq(memberships.userId, profiles.userId))
    .where(and(eq(profiles.userId, userId), isPublic(now)))
    .limit(1);

  const match = row?.photo?.match(PHOTO_DATA_URL);
  return match ? { contentType: match[1], base64: match[2] } : null;
}

export async function countActiveMembers(db: Db, now: Date): Promise<number> {
  const [{ total }] = await db
    .select({ total: countDistinct(memberships.userId) })
    .from(memberships)
    .innerJoin(user, eq(user.id, memberships.userId))
    .where(
      and(
        eq(memberships.status, "active"),
        or(isNull(memberships.expiresAt), gt(memberships.expiresAt, now)),
        or(isNull(user.banned), eq(user.banned, false))
      )
    );
  return Number(total);
}

export const memberPhotoUrl = (userId: string, version: number) =>
  `/api/members/photo/${encodeURIComponent(userId)}?v=${version}`;

export const memberProfilePath = (userId: string) =>
  `/membership/members/${encodeURIComponent(userId)}`;

// Which of these members have a profile page anyone can open.
export async function publicMemberIds(db: Db, userIds: string[], now: Date): Promise<Set<string>> {
  if (userIds.length === 0) return new Set();
  const rows = await db
    .selectDistinct({ userId: profiles.userId })
    .from(profiles)
    .innerJoin(user, eq(user.id, profiles.userId))
    .innerJoin(memberships, eq(memberships.userId, profiles.userId))
    .where(and(inArray(profiles.userId, userIds), isPublic(now)));
  return new Set(rows.map(({ userId }) => userId));
}
