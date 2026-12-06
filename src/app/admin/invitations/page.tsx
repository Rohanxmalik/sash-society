import { sendInvitationsAction, sendTestInvitationAction } from "@/backend/admin/actions";
import { requireAdmin } from "@/backend/auth/session";
import { getDb } from "@/backend/db";
import { getEnv } from "@/backend/env";
import { invitationSummary, previewInvitation } from "@/backend/invitations/invitations";
import { welcomeEmailsEnabled } from "@/backend/runtime";
import { Button } from "@/frontend/components/ui/button";
import { FormAlert } from "@/frontend/components/ui/form-alert";

export default async function AdminInvitationsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { user } = await requireAdmin();
  const { notice } = await searchParams;

  const db = getDb();
  const [summary, preview] = await Promise.all([
    invitationSummary(db),
    previewInvitation(db, getEnv().BETTER_AUTH_URL),
  ]);
  const enabled = welcomeEmailsEnabled();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-ink font-heading">Welcome Emails</h1>
        <p className="mt-2 max-w-3xl text-sm text-ink-light">
          A one-time email to members carried over from the old list, telling them
          their membership is online and how to choose a password. It goes to
          active members who have never set a password, once each.
        </p>
      </div>

      {notice && <FormAlert tone="success">{notice}</FormAlert>}

      <dl className="grid gap-4 sm:grid-cols-3 text-sm">
        <div className="rounded-sm border border-ink/10 bg-white p-4">
          <dt className="text-ink-muted">Waiting</dt>
          <dd className="text-2xl font-black text-ink">{summary.waiting}</dd>
        </div>
        <div className="rounded-sm border border-ink/10 bg-white p-4">
          <dt className="text-ink-muted">Already emailed</dt>
          <dd className="text-2xl font-black text-ink">{summary.sent}</dd>
        </div>
        <div className="rounded-sm border border-ink/10 bg-white p-4">
          <dt className="text-ink-muted">No email address</dt>
          <dd className="text-2xl font-black text-ink">{summary.withoutEmail.length}</dd>
        </div>
      </dl>

      {summary.withoutEmail.length > 0 && (
        <p className="text-sm text-ink-light">
          Add an email on the member page first, or they cannot be sent this:{" "}
          {summary.withoutEmail.join(", ")}.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <form action={sendTestInvitationAction}>
          <Button type="submit" variant="outline" size="sm">
            Send a Test to {user.email}
          </Button>
        </form>
        <form action={sendInvitationsAction}>
          <Button type="submit" size="sm" disabled={!enabled || summary.waiting === 0}>
            Send to Waiting Members (up to 50)
          </Button>
        </form>
      </div>
      {!enabled && (
        <p className="text-sm text-ink-light">
          Sending is switched off until the client approves the email. To switch
          it on, set <code>WELCOME_EMAILS_ENABLED</code> to <code>true</code> on
          the host and redeploy.
        </p>
      )}

      <section aria-label="Email preview" className="rounded-sm border border-ink/10 bg-white p-5">
        <p className="text-xs uppercase tracking-wide text-ink-muted">Preview</p>
        <p className="mt-2 text-sm font-semibold text-ink">{preview.subject}</p>
        <pre className="mt-3 whitespace-pre-wrap font-sans text-sm text-ink-light">
          {preview.text}
        </pre>
      </section>
    </div>
  );
}
