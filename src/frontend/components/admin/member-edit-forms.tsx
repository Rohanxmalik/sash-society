import { saveMembershipAction, updateMemberDetailsAction } from "@/backend/admin/actions";
import { Button } from "@/frontend/components/ui/button";
import { FormField, SelectField } from "@/frontend/components/ui/form-field";
import { isoDateIndia } from "@/shared/dates";
import { hasRealEmail } from "@/shared/no-email";
import { membershipPlans } from "@/shared/plans";

type DetailsProps = {
  userId: string;
  name: string;
  email: string;
  phone: string;
};

// Corrects spelling mistakes and fills in what the society's old lists lacked.
export function MemberDetailsForm({ userId, name, email, phone }: DetailsProps) {
  const hasEmail = hasRealEmail(email);
  return (
    <form action={updateMemberDetailsAction} className="space-y-4 max-w-3xl">
      <input type="hidden" name="userId" value={userId} />
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField
          label="Full Name *"
          name="name"
          required
          defaultValue={name}
          hint="Printed on certificates and receipts."
        />
        <FormField
          label="Email Address"
          name="email"
          type="email"
          defaultValue={hasEmail ? email : ""}
          placeholder="No email on file"
          hint={hasEmail ? "They log in and reset passwords with it." : "Add one so they can log in."}
        />
        <FormField label="Phone" name="phone" type="tel" defaultValue={phone} />
      </div>
      <Button type="submit" size="sm" variant="outline">
        Save Details
      </Button>
    </form>
  );
}

type EditableMembership = {
  status: string;
  planSlug: string;
  memberNumber: string | null;
  startsAt: Date | null;
  expiresAt: Date | null;
};

type MembershipProps = { userId: string; membership: EditableMembership | null };

// Only active or expired memberships are edited here. An application waiting
// for approval, or a removed member, has its own buttons above.
export function MembershipForm({ userId, membership }: MembershipProps) {
  if (membership?.status === "pending_approval" || membership?.status === "removed") {
    return (
      <p className="text-sm text-ink-light">
        {membership.status === "removed"
          ? "Reinstate the member to edit their membership."
          : "Approve or reject the application to edit the membership."}
      </p>
    );
  }

  const editing = membership?.status === "active" || membership?.status === "expired" ? membership : null;
  return (
    <form action={saveMembershipAction} className="space-y-4 max-w-4xl">
      <input type="hidden" name="userId" value={userId} />
      <h3 className="text-base font-bold text-ink font-heading">
        {editing ? "Edit Membership" : "Add Membership"}
      </h3>
      <div className="grid gap-4 sm:grid-cols-4">
        <SelectField label="Plan *" name="planSlug" required defaultValue={editing?.planSlug ?? ""}>
          <option value="" disabled>
            Choose a plan
          </option>
          {membershipPlans.map((plan) => (
            <option key={plan.slug} value={plan.slug}>
              {plan.name}
            </option>
          ))}
        </SelectField>
        <FormField
          label="Number"
          name="memberNumber"
          defaultValue={editing?.memberNumber ?? ""}
          placeholder="Next number"
        />
        <FormField label="Joined" name="startsOn" type="date" defaultValue={isoDateIndia(editing?.startsAt)} />
        <FormField label="Expires" name="expiresOn" type="date" defaultValue={isoDateIndia(editing?.expiresAt)} />
      </div>
      <p className="text-xs text-ink-muted">
        Changing the plan also changes the plan code in the number. Leave Expires blank to work it
        out from the plan; life plans never expire.
        {editing ? "" : " Leave Number blank to issue the next one, and Joined blank to start today."}
      </p>
      <Button type="submit" size="sm" variant="outline">
        Save Membership
      </Button>
    </form>
  );
}
