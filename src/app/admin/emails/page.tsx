import { sendNextBatchAction } from "@/backend/announcements/actions";
import { AUDIENCES, audienceCounts, listAnnouncements } from "@/backend/announcements/announcements";
import { requireAdmin } from "@/backend/auth/session";
import { getDb } from "@/backend/db";
import { AnnouncementComposer } from "@/frontend/components/admin/announcement-composer";
import { ConfirmButton } from "@/frontend/components/admin/confirm-button";
import { FormAlert } from "@/frontend/components/ui/form-alert";
import { formatDateIndia } from "@/shared/dates";

export default async function AdminEmailsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { user } = await requireAdmin();
  const { notice } = await searchParams;

  const db = getDb();
  const now = new Date();
  const [counts, sentEmails] = await Promise.all([audienceCounts(db, now), listAnnouncements(db, now)]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black text-ink font-heading">Email Members</h1>
        <p className="mt-2 max-w-3xl text-sm text-ink-light">
          Send news, a call for papers or any notice to all members at once. Send a test
          to yourself first to check how it looks. Replies go to info@sass-socio.org.
        </p>
      </div>

      {notice && <FormAlert tone="success">{notice}</FormAlert>}

      <AnnouncementComposer
        adminEmail={user.email}
        counts={{ active: counts.active, all: counts.all }}
      />

      {counts.withoutEmail > 0 && (
        <p className="text-sm text-ink-light">
          {counts.withoutEmail} {counts.withoutEmail === 1 ? "account has" : "accounts have"} no
          email address and cannot be emailed. Add one on the member&apos;s page in Members.
        </p>
      )}

      <section aria-label="Sent emails" className="space-y-4">
        <h2 className="text-lg font-bold text-ink font-heading">Sent Emails</h2>
        {sentEmails.length === 0 ? (
          <p className="text-sm text-ink-muted">No emails sent yet.</p>
        ) : (
          <ul className="space-y-3">
            {sentEmails.map((email) => (
              <li key={email.id} className="rounded-sm border border-ink/10 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-ink">{email.subject}</p>
                    <p className="mt-1 text-xs text-ink-muted">
                      {AUDIENCES[email.audience]} · {formatDateIndia(email.createdAt)} ·{" "}
                      {email.createdBy}
                    </p>
                  </div>
                  <p className="text-sm text-ink-light">
                    Sent {email.sent}
                    {email.waiting > 0 && ` · ${email.waiting} waiting`}
                  </p>
                </div>
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm text-brand-teal">Show message</summary>
                  <pre className="mt-2 whitespace-pre-wrap font-sans text-sm text-ink-light">
                    {email.body}
                  </pre>
                </details>
                {email.waiting > 0 && (
                  <form action={sendNextBatchAction} className="mt-4">
                    <input type="hidden" name="announcementId" value={email.id} />
                    <ConfirmButton
                      variant="primary"
                      question={`Send "${email.subject}" to the next ${Math.min(email.waiting, 50)} people?`}
                    >
                      Send to Next {Math.min(email.waiting, 50)}
                    </ConfirmButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
