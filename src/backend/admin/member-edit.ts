import { and, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { nextMemberNumber } from "@/backend/db/numbers";
import { memberships, profiles, user } from "@/backend/db/schema";
import type { Db } from "@/backend/db/types";
import { computeExpiry } from "@/backend/members/rules";
import { findProfile, savePhoto, saveProfile } from "@/backend/profiles/repository";
import { clientConfig } from "@/shared/client-config";
import { hasRealEmail } from "@/shared/no-email";
import { DEFAULT_DESIGNATION, findPlan, type MembershipPlan } from "@/shared/plans";
import { emailAddress, personName, phoneNumber } from "@/shared/validation/fields";
import { adminProfileSchema, photoSchema } from "@/shared/validation/profile";
import type { AdminResult } from "./members";

const NOT_FOUND: AdminResult = { ok: false, message: "This member could not be found." };

const detailsSchema = z.object({
  name: personName,
  email: z.union([z.literal(""), emailAddress]),
  phone: z.union([z.literal(""), phoneNumber]),
});

export type MemberDetailsInput = { name: string; email: string; phone: string };

async function emailTakenByOther(db: Db, email: string, userId: string) {
  const [taken] = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
  return Boolean(taken && taken.id !== userId);
}

// Name, email and phone, kept the same on the account and the profile, so the
// login, documents and the members list all show the correction.
export async function updateMemberDetails(
  db: Db,
  userId: string,
  input: MemberDetailsInput
): Promise<AdminResult> {
  const parsed = detailsSchema.safeParse({
    name: input.name.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const { name, phone } = parsed.data;

  const [account] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!account) return NOT_FOUND;

  const hadEmail = hasRealEmail(account.email);
  if (!parsed.data.email && hadEmail) {
    return { ok: false, message: "An email on file cannot be cleared. Correct it instead." };
  }
  const email = parsed.data.email || account.email;
  if (await emailTakenByOther(db, email, userId)) {
    return { ok: false, message: "Another member already uses this email." };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(user)
      .set({ name, email, emailVerified: hasRealEmail(email) })
      .where(eq(user.id, userId));
    await tx
      .insert(profiles)
      .values({ userId, fullName: name, phone, designation: DEFAULT_DESIGNATION })
      .onConflictDoUpdate({
        target: profiles.userId,
        set: { fullName: name, phone, updatedAt: new Date() },
      });
  });
  return { ok: true, message: "Member details saved." };
}

export type MembershipInput = {
  planSlug: string;
  memberNumber: string;
  startsOn: string;
  expiresOn: string;
};

const isoDate = z.union([z.literal(""), z.iso.date()]);
const startOfDay = (date: string) => new Date(`${date}T00:00:00Z`);
const endOfDay = (date: string) => new Date(`${date}T23:59:59+05:30`);
const NUMBER_PATTERN = /^SASS\/[A-Z]{2}\/(\d{4})\/(\d+)$/;

// A plan change keeps the member's place in the sequence: SASS/ST/2026/0064
// becomes SASS/OM/2026/0064.
function numberForPlan(number: string, plan: MembershipPlan) {
  const match = NUMBER_PATTERN.exec(number);
  return match ? `SASS/${plan.numberCode}/${match[1]}/${match[2]}` : number;
}

// A blank joining date keeps the one on file, or starts a new membership today.
function datesFor(plan: MembershipPlan, input: MembershipInput, fallbackStart: Date) {
  const startsAt = input.startsOn ? startOfDay(input.startsOn) : fallbackStart;
  const { term } = clientConfig.membership;
  if (plan.durationMonths === null) return { startsAt, expiresAt: null };
  const expiresAt = input.expiresOn ? endOfDay(input.expiresOn) : computeExpiry(plan, startsAt, term);
  return { startsAt, expiresAt };
}

async function latestMembership(db: Db, userId: string) {
  const [latest] = await db
    .select()
    .from(memberships)
    .where(eq(memberships.userId, userId))
    .orderBy(desc(memberships.createdAt))
    .limit(1);
  return latest ?? null;
}

async function numberTaken(db: Db, number: string, membershipId: string | null) {
  const [taken] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      membershipId
        ? and(eq(memberships.memberNumber, number), ne(memberships.id, membershipId))
        : eq(memberships.memberNumber, number)
    )
    .limit(1);
  return Boolean(taken);
}

type Editable = typeof memberships.$inferSelect;

// A blank or unchanged number keeps the member's number, with the new plan's code.
function numberFor(editing: Editable | null, typed: string, plan: MembershipPlan) {
  if (editing && (!typed || typed === editing.memberNumber)) {
    return editing.memberNumber ? numberForPlan(editing.memberNumber, plan) : null;
  }
  return typed || null;
}

type Checked = { ok: true; plan: MembershipPlan } | { ok: false; message: string };

function checkInput(input: MembershipInput): Checked {
  const plan = findPlan(input.planSlug);
  if (!plan) return { ok: false, message: "Choose a plan." };
  if (!isoDate.safeParse(input.startsOn).success || !isoDate.safeParse(input.expiresOn).success) {
    return { ok: false, message: "Use dates in the format YYYY-MM-DD." };
  }
  return { ok: true, plan };
}

// Plan, number and dates of the member's current membership, or a new active
// one for someone who has none. Approval, removal and reinstating keep their
// own buttons, because they also handle payments and logins.
export async function saveMembership(
  db: Db,
  userId: string,
  raw: MembershipInput,
  now: Date
): Promise<AdminResult> {
  const input = { ...raw, memberNumber: raw.memberNumber.trim(), startsOn: raw.startsOn.trim(), expiresOn: raw.expiresOn.trim() };
  const checked = checkInput(input);
  if (!checked.ok) return checked;
  const { plan } = checked;

  const [account] = await db.select({ id: user.id }).from(user).where(eq(user.id, userId)).limit(1);
  if (!account) return NOT_FOUND;

  const current = await latestMembership(db, userId);
  if (current?.status === "pending_approval") {
    return { ok: false, message: "Approve or reject the application first." };
  }
  if (current?.status === "removed") return { ok: false, message: "Reinstate the member first." };
  const editing = current && (current.status === "active" || current.status === "expired") ? current : null;

  const { startsAt, expiresAt } = datesFor(plan, input, editing?.startsAt ?? now);
  if (expiresAt && expiresAt <= startsAt) {
    return { ok: false, message: "The expiry date must be after the joining date." };
  }

  const number = numberFor(editing, input.memberNumber, plan);
  if (number && (await numberTaken(db, number, editing?.id ?? null))) {
    return { ok: false, message: `Another membership already uses number ${number}.` };
  }

  const fields = { planSlug: plan.slug, status: "active" as const, startsAt, expiresAt };
  await db.transaction(async (tx) => {
    const memberNumber =
      number ??
      (await nextMemberNumber(tx, plan.numberCode, startsAt, clientConfig.membership.firstMemberNumber));
    if (editing) {
      const expiryChanged = editing.expiresAt?.getTime() !== expiresAt?.getTime();
      await tx
        .update(memberships)
        .set({ ...fields, memberNumber, ...(expiryChanged ? { reminderSentAt: null } : {}) })
        .where(eq(memberships.id, editing.id));
    } else {
      await tx.insert(memberships).values({ ...fields, userId, memberNumber });
    }
  });
  return { ok: true, message: "Membership saved." };
}

// The public profile of a member, filled in by an admin. The name and phone on
// file stay as they are.
export async function saveMemberProfile(db: Db, userId: string, input: unknown): Promise<AdminResult> {
  const parsed = adminProfileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };

  const [account] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!account) return NOT_FOUND;
  const profile = await findProfile(db, userId);

  await saveProfile(db, userId, {
    ...parsed.data,
    fullName: profile?.fullName ?? account.name,
    phone: profile?.phone ?? "",
  });
  return { ok: true, message: "Profile saved." };
}

export async function saveMemberPhoto(db: Db, userId: string, input: unknown): Promise<AdminResult> {
  const parsed = photoSchema.nullable().safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };

  const [account] = await db.select({ id: user.id }).from(user).where(eq(user.id, userId)).limit(1);
  if (!account) return NOT_FOUND;
  if (!(await findProfile(db, userId))) return { ok: false, message: "Save the member's details first." };

  await savePhoto(db, userId, parsed.data);
  return { ok: true, message: "Photo saved." };
}
