import { and, asc, count, eq, isNull, notExists, or } from "drizzle-orm";
import type { AdminResult } from "@/backend/admin/members";
import { account, memberInvitations, memberships, profiles, user } from "@/backend/db/schema";
import type { Db } from "@/backend/db/types";
import { memberInvitationEmail } from "@/backend/email/templates";
import type { PaymentDeps } from "@/backend/payments/deps";
import { safeLogValue } from "@/backend/safe-log";
import { hasRealEmail } from "@/shared/no-email";
import { findPlan } from "@/shared/plans";

type Deps = Pick<PaymentDeps, "db" | "sendEmail" | "baseURL">;

export type Invitee = {
  userId: string;
  email: string;
  name: string;
  planSlug: string;
  memberNumber: string | null;
  expiresAt: Date | null;
};

// Resend's free plan takes two emails a second.
const SEND_GAP_MS = 600;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const SAMPLE: Invitee = {
  userId: "sample",
  email: "",
  name: "Sample Member",
  planSlug: "life-india",
  memberNumber: "SASS/L/0001",
  expiresAt: null,
};

// Active, not removed, and never set a password: the members carried over from
// the old list, plus anyone added later the same way.
async function membersWithoutPassword(db: Db) {
  const rows = await db
    .select({
      userId: user.id,
      email: user.email,
      name: profiles.fullName,
      planSlug: memberships.planSlug,
      memberNumber: memberships.memberNumber,
      expiresAt: memberships.expiresAt,
      invitedAt: memberInvitations.sentAt,
    })
    .from(user)
    .innerJoin(profiles, eq(profiles.userId, user.id))
    .innerJoin(
      memberships,
      and(eq(memberships.userId, user.id), eq(memberships.status, "active"))
    )
    .leftJoin(memberInvitations, eq(memberInvitations.userId, user.id))
    .where(
      and(
        or(isNull(user.banned), eq(user.banned, false)),
        notExists(
          db
            .select({ id: account.id })
            .from(account)
            .where(and(eq(account.userId, user.id), eq(account.providerId, "credential")))
        )
      )
    )
    .orderBy(asc(profiles.fullName));

  const seen = new Set<string>();
  return rows.filter(({ userId }) => !seen.has(userId) && seen.add(userId));
}

export async function listInvitees(db: Db): Promise<Invitee[]> {
  const rows = await membersWithoutPassword(db);
  return rows
    .filter(({ email, invitedAt }) => !invitedAt && hasRealEmail(email))
    .map(({ userId, email, name, planSlug, memberNumber, expiresAt }) => ({
      userId,
      email,
      name,
      planSlug,
      memberNumber,
      expiresAt,
    }));
}

export async function invitationSummary(db: Db) {
  const [rows, [{ sent }]] = await Promise.all([
    membersWithoutPassword(db),
    db.select({ sent: count() }).from(memberInvitations),
  ]);
  return {
    waiting: rows.filter(({ email, invitedAt }) => !invitedAt && hasRealEmail(email)).length,
    sent,
    withoutEmail: rows.filter(({ email }) => !hasRealEmail(email)).map(({ name }) => name),
  };
}

function invitationFor(invitee: Invitee, to: string, baseURL: string) {
  return memberInvitationEmail({
    to,
    name: invitee.name,
    planName: findPlan(invitee.planSlug)?.name ?? invitee.planSlug,
    memberNumber: invitee.memberNumber,
    expiresAt: invitee.expiresAt,
    siteUrl: baseURL,
  });
}

// Sends to the next `limit` members still waiting. A failed email is logged and
// that member stays waiting, so the next run tries them again.
export async function sendInvitations(
  deps: Deps,
  { limit, pause = wait }: { limit: number; pause?: (ms: number) => Promise<void> }
): Promise<{ sent: number; failed: string[] }> {
  const invitees = (await listInvitees(deps.db)).slice(0, limit);
  let sent = 0;
  const failed: string[] = [];

  for (const [index, invitee] of invitees.entries()) {
    if (index > 0) await pause(SEND_GAP_MS);
    try {
      await deps.sendEmail(invitationFor(invitee, invitee.email, deps.baseURL));
      await deps.db
        .insert(memberInvitations)
        .values({ userId: invitee.userId })
        .onConflictDoNothing();
      sent += 1;
    } catch (error) {
      console.error("Failed to send membership invitation", {
        userId: invitee.userId,
        error: safeLogValue(error),
      });
      failed.push(invitee.name);
    }
  }
  return { sent, failed };
}

// The email as the next member will receive it, for the admin page.
export async function previewInvitation(db: Db, baseURL: string) {
  const [first] = await listInvitees(db);
  const invitee = first ?? { ...SAMPLE, email: "member@example.org" };
  return invitationFor(invitee, invitee.email, baseURL);
}

// A copy for the admin to check, or to forward to the client for approval.
// Nobody is recorded as emailed.
export async function sendTestInvitation(deps: Deps, to: string): Promise<AdminResult> {
  const [first] = await listInvitees(deps.db);
  const email = invitationFor(first ?? SAMPLE, to, deps.baseURL);

  try {
    await deps.sendEmail({ ...email, subject: `[Test] ${email.subject}` });
    return { ok: true, message: `Test email sent to ${to}.` };
  } catch (error) {
    console.error("Failed to send test invitation", safeLogValue(error));
    return { ok: false, message: "The test email could not be sent." };
  }
}
