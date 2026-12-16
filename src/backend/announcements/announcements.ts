import { and, desc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";
import type { AdminResult } from "@/backend/admin/members";
import {
  announcementDeliveries,
  announcements,
  memberships,
  profiles,
  user,
  type AnnouncementAudience,
} from "@/backend/db/schema";
import type { Db } from "@/backend/db/types";
import { announcementEmail } from "@/backend/email/templates";
import type { PaymentDeps } from "@/backend/payments/deps";
import { safeLogValue } from "@/backend/safe-log";
import { hasRealEmail } from "@/shared/no-email";

type Deps = Pick<PaymentDeps, "db" | "sendEmail">;

export const AUDIENCES: Record<AnnouncementAudience, string> = {
  active: "Active members",
  all: "Everyone with an account",
};

const messageSchema = z.object({
  subject: z.string().trim().min(1, "Write a subject.").max(150, "Keep the subject under 150 characters."),
  body: z.string().trim().min(1, "Write the message.").max(10_000, "Keep the message under 10,000 characters."),
});

const announcementSchema = messageSchema.extend({
  audience: z.enum(["active", "all"], { message: "Choose who receives this email." }),
});

export type AnnouncementMessage = z.infer<typeof messageSchema>;

type Recipient = { userId: string; email: string; name: string };

// Resend's free plan takes two emails a second.
const SEND_GAP_MS = 600;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const notBanned = or(isNull(user.banned), eq(user.banned, false));

async function accounts(db: Db, audience: AnnouncementAudience, now: Date) {
  const base = db
    .selectDistinct({ userId: user.id, email: user.email, name: profiles.fullName, fallback: user.name })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id));

  const rows =
    audience === "active"
      ? await base
          .innerJoin(memberships, eq(memberships.userId, user.id))
          .where(
            and(
              notBanned,
              eq(memberships.status, "active"),
              or(isNull(memberships.expiresAt), gt(memberships.expiresAt, now))
            )
          )
      : await base.where(notBanned);

  return rows
    .map(({ userId, email, name, fallback }) => ({ userId, email, name: name ?? fallback }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email));
}

export async function recipientsFor(
  db: Db,
  audience: AnnouncementAudience,
  now: Date
): Promise<Recipient[]> {
  return (await accounts(db, audience, now)).filter(({ email }) => hasRealEmail(email));
}

export async function audienceCounts(db: Db, now: Date) {
  const [active, all] = await Promise.all([
    recipientsFor(db, "active", now),
    accounts(db, "all", now),
  ]);
  return {
    active: active.length,
    all: all.filter(({ email }) => hasRealEmail(email)).length,
    withoutEmail: all.filter(({ email }) => !hasRealEmail(email)).length,
  };
}

export async function createAnnouncement(
  db: Db,
  input: unknown,
  createdBy: string
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const parsed = announcementSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };

  const [row] = await db
    .insert(announcements)
    .values({ ...parsed.data, createdBy })
    .returning({ id: announcements.id });
  return { ok: true, id: row.id };
}

async function waitingFor(db: Db, announcementId: string, audience: AnnouncementAudience, now: Date) {
  const [recipients, delivered] = await Promise.all([
    recipientsFor(db, audience, now),
    db
      .select({ userId: announcementDeliveries.userId })
      .from(announcementDeliveries)
      .where(eq(announcementDeliveries.announcementId, announcementId)),
  ]);
  const done = new Set(delivered.map(({ userId }) => userId));
  return recipients.filter(({ userId }) => !done.has(userId));
}

// Sends to the next `limit` people still waiting. A failed email is logged and
// that person stays waiting, so the next batch tries them again.
export async function sendAnnouncement(
  deps: Deps,
  announcementId: string,
  {
    limit,
    now,
    pause = wait,
  }: { limit: number; now: Date; pause?: (ms: number) => Promise<void> }
): Promise<{ sent: number; failed: string[]; waiting: number }> {
  const [announcement] = await deps.db
    .select()
    .from(announcements)
    .where(eq(announcements.id, announcementId))
    .limit(1);
  if (!announcement) return { sent: 0, failed: [], waiting: 0 };

  const waiting = await waitingFor(deps.db, announcement.id, announcement.audience, now);
  let sent = 0;
  const failed: string[] = [];

  for (const [index, recipient] of waiting.slice(0, limit).entries()) {
    if (index > 0) await pause(SEND_GAP_MS);
    try {
      await deps.sendEmail(
        announcementEmail({
          to: recipient.email,
          name: recipient.name,
          subject: announcement.subject,
          body: announcement.body,
        })
      );
      await deps.db
        .insert(announcementDeliveries)
        .values({ announcementId: announcement.id, userId: recipient.userId })
        .onConflictDoNothing();
      sent += 1;
    } catch (error) {
      console.error("Failed to send announcement", {
        announcementId: announcement.id,
        userId: recipient.userId,
        error: safeLogValue(error),
      });
      failed.push(recipient.name);
    }
  }
  return { sent, failed, waiting: waiting.length - sent };
}

// A copy for the admin to check before anyone else gets it. Nothing is saved.
export async function sendTestAnnouncement(
  deps: Deps,
  input: unknown,
  to: string
): Promise<AdminResult> {
  const parsed = messageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };

  const email = announcementEmail({ to, name: "Member Name", ...parsed.data });
  try {
    await deps.sendEmail({ ...email, subject: `[Test] ${email.subject}` });
    return { ok: true, message: `Test email sent to ${to}.` };
  } catch (error) {
    console.error("Failed to send test announcement", safeLogValue(error));
    return { ok: false, message: "The test email could not be sent." };
  }
}

export type AnnouncementSummary = {
  id: string;
  subject: string;
  body: string;
  audience: AnnouncementAudience;
  createdBy: string;
  createdAt: Date;
  sent: number;
  waiting: number;
};

export async function listAnnouncements(db: Db, now: Date): Promise<AnnouncementSummary[]> {
  const rows = await db.select().from(announcements).orderBy(desc(announcements.createdAt));
  if (rows.length === 0) return [];

  const [delivered, active, all] = await Promise.all([
    db
      .select({ id: announcementDeliveries.announcementId, userId: announcementDeliveries.userId })
      .from(announcementDeliveries)
      .where(inArray(announcementDeliveries.announcementId, rows.map(({ id }) => id))),
    recipientsFor(db, "active", now),
    recipientsFor(db, "all", now),
  ]);
  const deliveredById = new Map<string, Set<string>>();
  for (const { id, userId } of delivered) {
    deliveredById.set(id, (deliveredById.get(id) ?? new Set<string>()).add(userId));
  }

  return rows.map((row) => {
    const recipients = row.audience === "active" ? active : all;
    const done = deliveredById.get(row.id) ?? new Set<string>();
    return {
      ...row,
      sent: done.size,
      waiting: recipients.filter(({ userId }) => !done.has(userId)).length,
    };
  });
}
