"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { AdminResult } from "@/backend/admin/members";
import { requireAdmin } from "@/backend/auth/session";
import { getPaymentDeps } from "@/backend/runtime";
import { createAnnouncement, sendAnnouncement, sendTestAnnouncement } from "./announcements";

// Half of Resend's free daily allowance, so other emails still go out that day.
const BATCH = 50;
const PAGE = "/admin/emails";

function batchMessage({ sent, failed, waiting }: { sent: number; failed: string[]; waiting: number }) {
  const parts = [`Sent ${sent}.`];
  if (failed.length) parts.push(`Not sent, and tried again next time: ${failed.join(", ")}.`);
  if (waiting) parts.push(`${waiting} still waiting: click "Send to Next ${BATCH}" to continue.`);
  return parts.join(" ");
}

export async function sendTestAnnouncementAction(input: unknown): Promise<AdminResult> {
  const { user } = await requireAdmin();
  return sendTestAnnouncement(getPaymentDeps(), input, user.email);
}

// Saves the email and sends the first batch.
export async function createAnnouncementAction(input: unknown): Promise<AdminResult> {
  const { user } = await requireAdmin();
  const deps = getPaymentDeps();

  const created = await createAnnouncement(deps.db, input, user.email);
  if (!created.ok) return created;

  const result = await sendAnnouncement(deps, created.id, { limit: BATCH, now: new Date() });
  revalidatePath(PAGE);
  return { ok: result.failed.length === 0, message: batchMessage(result) };
}

export async function sendNextBatchAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("announcementId") ?? "");
  const result = await sendAnnouncement(getPaymentDeps(), id, { limit: BATCH, now: new Date() });
  revalidatePath(PAGE);
  redirect(`${PAGE}?notice=${encodeURIComponent(batchMessage(result))}`);
}
