"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/backend/auth/session";
import { COMMITTEES_TAG } from "@/backend/committees/cache-tag";
import { linkCommitteePerson, unlinkCommitteePerson } from "@/backend/committees/links";
import { getDb } from "@/backend/db";
import { sendInvitations, sendTestInvitation } from "@/backend/invitations/invitations";
import { sendPaymentEmail } from "@/backend/payments/notify";
import { MEMBERS_TAG } from "@/backend/profiles/cache-tag";
import { memberProfilePath } from "@/backend/profiles/public";
import { getPaymentDeps, welcomeEmailsEnabled } from "@/backend/runtime";
import { safeLogValue } from "@/backend/safe-log";
import { safeRedirectPath } from "@/shared/safe-redirect";
import { importMembers, type ImportResult } from "./import-members";
import {
  saveMemberPhoto,
  saveMemberProfile,
  saveMembership,
  updateMemberDetails,
} from "./member-edit";
import {
  approveMembership,
  reinstateMember,
  rejectMembership,
  removeMember,
  resendWelcomeEmail,
  type AdminResult,
} from "./members";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
// Half of Resend's free daily allowance, so other emails still go out that day.
const WELCOME_BATCH = 50;

const field = (formData: FormData, name: string) =>
  String(formData.get(name) ?? "");

function finish(path: string, result: AdminResult) {
  revalidatePath("/admin", "layout");
  const notice = result.message ?? "Done.";
  const failed = result.ok ? "" : "&failed=1";
  redirect(`${path}?notice=${encodeURIComponent(notice)}${failed}`);
}

const memberPath = (formData: FormData) =>
  `/admin/members/${encodeURIComponent(field(formData, "userId"))}`;

export async function approveAction(formData: FormData) {
  const { user } = await requireAdmin();
  const result = await approveMembership(
    getPaymentDeps(),
    field(formData, "membershipId"),
    user.email
  );
  finish(memberPath(formData), result);
}

export async function rejectAction(formData: FormData) {
  const { user } = await requireAdmin();
  const result = await rejectMembership(
    getPaymentDeps(),
    field(formData, "membershipId"),
    user.email
  );
  finish(memberPath(formData), result);
}

export async function removeAction(formData: FormData) {
  const { user } = await requireAdmin();
  const userId = field(formData, "userId");
  const result =
    userId === user.id
      ? { ok: false as const, message: "You cannot remove your own account." }
      : await removeMember(
          getPaymentDeps(),
          userId,
          field(formData, "reason"),
          user.email
        );
  finish(memberPath(formData), result);
}

export async function reinstateAction(formData: FormData) {
  await requireAdmin();
  const result = await reinstateMember(
    getPaymentDeps(),
    field(formData, "userId")
  );
  finish(memberPath(formData), result);
}

export async function updateMemberDetailsAction(formData: FormData) {
  await requireAdmin();
  const result = await updateMemberDetails(getDb(), field(formData, "userId"), {
    name: field(formData, "name"),
    email: field(formData, "email"),
    phone: field(formData, "phone"),
  });
  // Committee pages show linked members' names from a cache.
  if (result.ok) updateTag(COMMITTEES_TAG);
  finish(memberPath(formData), result);
}

export async function saveMembershipAction(formData: FormData) {
  await requireAdmin();
  const result = await saveMembership(
    getDb(),
    field(formData, "userId"),
    {
      planSlug: field(formData, "planSlug"),
      memberNumber: field(formData, "memberNumber"),
      startsOn: field(formData, "startsOn"),
      expiresOn: field(formData, "expiresOn"),
    },
    new Date()
  );
  finish(memberPath(formData), result);
}

// A member's admin page, public profile and committee cards show the change.
function refreshMemberPages(userId: string) {
  revalidatePath(`/admin/members/${userId}`);
  revalidatePath(memberProfilePath(userId));
  updateTag(COMMITTEES_TAG);
  updateTag(MEMBERS_TAG);
}

// Bound to one member on their admin page, so the shared profile form and
// photo uploader save to that member.
export async function saveMemberProfileAction(userId: string, input: unknown): Promise<AdminResult> {
  await requireAdmin();
  const result = await saveMemberProfile(getDb(), userId, input);
  if (result.ok) refreshMemberPages(userId);
  return result;
}

export async function saveMemberPhotoAction(userId: string, input: unknown): Promise<AdminResult> {
  await requireAdmin();
  const result = await saveMemberPhoto(getDb(), userId, input);
  if (result.ok) refreshMemberPages(userId);
  return result;
}

export async function linkCommitteeAction(formData: FormData) {
  await requireAdmin();
  const result = await linkCommitteePerson(
    getDb(),
    field(formData, "personId"),
    field(formData, "userId")
  );
  updateTag(COMMITTEES_TAG);
  finish("/admin/committees", result);
}

export async function unlinkCommitteeAction(formData: FormData) {
  await requireAdmin();
  const result = await unlinkCommitteePerson(getDb(), field(formData, "personId"));
  updateTag(COMMITTEES_TAG);
  finish("/admin/committees", result);
}

export async function sendInvitationsAction() {
  await requireAdmin();

  let result: AdminResult = {
    ok: false,
    message:
      "Sending is switched off. Set WELCOME_EMAILS_ENABLED to true once the client has approved the email.",
  };
  if (welcomeEmailsEnabled()) {
    const { sent, failed } = await sendInvitations(getPaymentDeps(), {
      limit: WELCOME_BATCH,
    });
    result = {
      ok: failed.length === 0,
      message: failed.length
        ? `Sent ${sent}. Not sent, and tried again next time: ${failed.join(", ")}.`
        : `Sent ${sent}.`,
    };
  }
  finish("/admin/invitations", result);
}

export async function sendTestInvitationAction() {
  const { user } = await requireAdmin();
  const result = await sendTestInvitation(getPaymentDeps(), user.email);
  finish("/admin/invitations", result);
}

export async function resendWelcomeAction(formData: FormData) {
  await requireAdmin();
  const result = await resendWelcomeEmail(
    getPaymentDeps(),
    field(formData, "membershipId")
  );
  finish(memberPath(formData), result);
}

export async function resendPaymentEmailAction(formData: FormData) {
  await requireAdmin();
  let result: AdminResult = { ok: true, message: "Email sent." };
  try {
    await sendPaymentEmail(getPaymentDeps(), field(formData, "paymentId"));
  } catch (error) {
    console.error("Failed to resend payment email", safeLogValue(error));
    result = { ok: false, message: "The email could not be sent." };
  }
  finish(safeRedirectPath(field(formData, "returnTo"), "/admin/payments"), result);
}

export async function importMembersAction(
  _previous: ImportResult | null,
  formData: FormData
): Promise<ImportResult> {
  await requireAdmin();

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { created: 0, problems: ["Please choose a CSV file."] };
  }
  if (file.size > MAX_IMPORT_BYTES) {
    return { created: 0, problems: ["This file is too large."] };
  }

  const result = await importMembers(getDb(), await file.text());
  revalidatePath("/admin", "layout");
  return result;
}
