import { notFound } from "next/navigation";
import {
  approveAction,
  reinstateAction,
  rejectAction,
  removeAction,
  resendWelcomeAction,
  saveMemberPhotoAction,
  saveMemberProfileAction,
} from "@/backend/admin/actions";
import { getMemberDetail } from "@/backend/admin/members";
import { requireAdmin } from "@/backend/auth/session";
import { getDb } from "@/backend/db";
import { memberProfilePath } from "@/backend/profiles/public";
import type { Membership } from "@/backend/members/repository";
import { displayStatus } from "@/backend/members/rules";
import { AdminTable, Cell } from "@/frontend/components/admin/admin-table";
import { ConfirmButton } from "@/frontend/components/admin/confirm-button";
import { MemberDetailsForm, MembershipForm } from "@/frontend/components/admin/member-edit-forms";
import { Button } from "@/frontend/components/ui/button";
import { FormAlert } from "@/frontend/components/ui/form-alert";
import { FormField } from "@/frontend/components/ui/form-field";
import { PhotoUploader } from "@/frontend/components/profile/photo-uploader";
import { ProfileForm } from "@/frontend/components/profile/profile-form";
import { formatDateIndia } from "@/shared/dates";
import { hasRealEmail } from "@/shared/no-email";
import { findEvent } from "@/shared/events";
import { statusLabel } from "@/shared/membership-status";
import { formatMoney, type Currency } from "@/shared/money";
import { findPlan } from "@/shared/plans";

const dateCell = (date: Date | null) => (date ? formatDateIndia(date) : null);

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-ink-muted">{label}</dt>
      <dd className="mt-1 text-sm text-ink whitespace-pre-line">{value}</dd>
    </div>
  );
}

function MembershipActions({ membership }: { membership: Membership }) {
  const hidden = (
    <>
      <input type="hidden" name="membershipId" value={membership.id} />
      <input type="hidden" name="userId" value={membership.userId} />
    </>
  );

  if (membership.status === "pending_approval") {
    return (
      <div className="flex flex-wrap gap-2">
        <form action={approveAction}>
          {hidden}
          <Button type="submit" size="sm" variant="secondary">
            Approve
          </Button>
        </form>
        <form action={rejectAction}>
          {hidden}
          <ConfirmButton question="Reject this application and refund the payment? This cannot be undone.">
            Reject and Refund
          </ConfirmButton>
        </form>
      </div>
    );
  }

  if (membership.status === "active") {
    return (
      <div className="flex flex-wrap gap-2">
        <form action={resendWelcomeAction}>
          {hidden}
          <Button type="submit" size="sm" variant="outline">
            Resend Welcome Email
          </Button>
        </form>
        <Button
          href={`/api/documents/certificate/${membership.id}`}
          size="sm"
          variant="outline"
          fileLink
        >
          Certificate
        </Button>
      </div>
    );
  }

  return null;
}

export default async function AdminMemberPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; failed?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { notice, failed } = await searchParams;

  const member = await getMemberDetail(getDb(), id);
  if (!member) notFound();

  const { profile } = member;
  const now = new Date();
  const memberHasEmail = hasRealEmail(member.email);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black text-ink font-heading">{member.name}</h1>
        <p className="text-sm text-ink-light break-all">
          {memberHasEmail ? member.email : "No email on file"}
        </p>
      </div>

      {notice && <FormAlert tone={failed ? "error" : "success"}>{notice}</FormAlert>}

      <div className="space-y-3">
        <h2 className="text-lg font-bold text-ink font-heading">Member Details</h2>
        <MemberDetailsForm
          userId={member.id}
          name={profile?.fullName ?? member.name}
          email={member.email}
          phone={profile?.phone ?? ""}
        />
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-ink font-heading">Public Profile</h2>
          {profile && (
            <a href={memberProfilePath(member.id)} className="text-sm font-medium text-brand-teal hover:underline">
              View public profile →
            </a>
          )}
        </div>
        {profile ? (
          <div className="max-w-3xl space-y-6 border border-ink/10 rounded-sm p-5">
            <PhotoUploader initial={profile.photo} save={saveMemberPhotoAction.bind(null, member.id)} />
            <ProfileForm
              admin
              save={saveMemberProfileAction.bind(null, member.id)}
              initial={{
                fullName: profile.fullName,
                phone: profile.phone,
                designation: profile.designation,
                institution: profile.institution ?? "",
                country: profile.country ?? "",
                bio: profile.bio ?? "",
                researchInterests: profile.researchInterests ?? "",
                website: profile.website ?? "",
                linkedin: profile.linkedin ?? "",
                twitter: profile.twitter ?? "",
                scholar: profile.scholar ?? "",
                education: profile.education ?? "",
                experience: profile.experience ?? "",
                publications: profile.publications ?? "",
                showInDirectory: profile.showInDirectory,
                showEmail: profile.showEmail,
              }}
            />
          </div>
        ) : (
          <p className="text-sm text-ink-light">Save the member&apos;s details above to start their profile.</p>
        )}
      </div>

      <dl className="grid gap-4 sm:grid-cols-3">
        <Field label="Signed Up" value={formatDateIndia(member.createdAt)} />
        <Field label="Removal Reason" value={member.banned ? member.banReason : null} />
      </dl>

      <div className="space-y-3">
        <h2 className="text-lg font-bold text-ink font-heading">Membership</h2>
        <AdminTable
          empty={member.memberships.length === 0}
          headers={["Plan", "Status", "Number", "Joined", "Expires", "Actions"]}
        >
          {member.memberships.map((membership) => (
            <tr key={membership.id}>
              <Cell>{findPlan(membership.planSlug)?.name ?? membership.planSlug}</Cell>
              <Cell>{statusLabel(displayStatus(membership, now))}</Cell>
              <Cell>{membership.memberNumber}</Cell>
              <Cell>{dateCell(membership.startsAt)}</Cell>
              <Cell>{dateCell(membership.expiresAt)}</Cell>
              <Cell>
                <MembershipActions membership={membership} />
              </Cell>
            </tr>
          ))}
        </AdminTable>
        <MembershipForm userId={member.id} membership={member.memberships[0] ?? null} />
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-bold text-ink font-heading">Payments</h2>
        <AdminTable
          empty={member.payments.length === 0}
          headers={["Date", "Description", "Amount", "Status", "Receipt"]}
        >
          {member.payments.map((payment) => (
            <tr key={payment.id}>
              <Cell>{dateCell(payment.paidAt)}</Cell>
              <Cell>{payment.description}</Cell>
              <Cell>{formatMoney(payment.amountMinor, payment.currency as Currency)}</Cell>
              <Cell>{payment.status}</Cell>
              <Cell>
                {payment.paidAt && (
                  <a
                    href={`/api/documents/receipt/${payment.id}`}
                    className="text-brand-teal hover:underline"
                  >
                    {payment.receiptNumber}
                  </a>
                )}
              </Cell>
            </tr>
          ))}
        </AdminTable>
      </div>

      {member.registrations.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-bold text-ink font-heading">Event Registrations</h2>
          <AdminTable headers={["Event", "Number", "Attending"]}>
            {member.registrations.map((registration) => {
              const event = findEvent(registration.eventId);
              return (
                <tr key={registration.id}>
                  <Cell>{event?.shortTitle ?? event?.title ?? registration.eventId}</Cell>
                  <Cell>{registration.registrationNumber}</Cell>
                  <Cell>{registration.optionId}</Cell>
                </tr>
              );
            })}
          </AdminTable>
        </div>
      )}

      <div className="border border-red-200 rounded-sm p-5 space-y-4">
        <h2 className="text-lg font-bold text-ink font-heading">Remove from Society</h2>
        {member.banned ? (
          <form action={reinstateAction}>
            <input type="hidden" name="userId" value={member.id} />
            <Button type="submit" size="sm" variant="secondary">
              Reinstate Member
            </Button>
          </form>
        ) : (
          <form action={removeAction} className="space-y-4 max-w-md">
            <input type="hidden" name="userId" value={member.id} />
            <p className="text-sm text-ink-light">
              Signs them out, blocks their login and takes them off the members
              list. No refund is issued. You can reinstate them later.
            </p>
            <FormField label="Reason *" name="reason" required />
            <ConfirmButton question="Remove this member from the society?">
              Remove Member
            </ConfirmButton>
          </form>
        )}
      </div>
    </div>
  );
}
