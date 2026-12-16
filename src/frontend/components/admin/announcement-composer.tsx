"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  createAnnouncementAction,
  sendTestAnnouncementAction,
} from "@/backend/announcements/actions";
import { Button } from "@/frontend/components/ui/button";
import { FormAlert } from "@/frontend/components/ui/form-alert";
import { FormField, TextAreaField } from "@/frontend/components/ui/form-field";

type Audience = "active" | "all";
type Result = { ok: boolean; message?: string } | null;

export function AnnouncementComposer({
  adminEmail,
  counts,
}: {
  adminEmail: string;
  counts: Record<Audience, number>;
}) {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<Audience>("active");
  const [busy, setBusy] = useState<"test" | "send" | null>(null);
  const [result, setResult] = useState<Result>(null);

  const recipients = counts[audience];
  const message = { subject, body, audience };

  const sendTest = async () => {
    setBusy("test");
    setResult(await sendTestAnnouncementAction(message));
    setBusy(null);
  };

  const send = async () => {
    const question = `Send "${subject.trim() || "this email"}" to ${recipients} ${
      recipients === 1 ? "person" : "people"
    }? This cannot be undone.`;
    if (!window.confirm(question)) return;

    setBusy("send");
    const outcome = await createAnnouncementAction(message);
    setResult(outcome);
    setBusy(null);
    if (outcome.ok || outcome.message?.startsWith("Sent")) {
      setSubject("");
      setBody("");
      router.refresh();
    }
  };

  return (
    <section
      aria-label="Write an email"
      className="space-y-5 rounded-sm border border-ink/10 bg-white p-6"
    >
      {result?.message && (
        <FormAlert tone={result.ok ? "success" : undefined}>{result.message}</FormAlert>
      )}

      <fieldset>
        <legend className="block text-sm font-medium text-ink mb-2">Send to</legend>
        <div className="flex flex-wrap gap-3">
          {(
            [
              ["active", "Active members"],
              ["all", "Everyone with an account"],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className={`flex cursor-pointer items-center gap-2 rounded-sm border px-4 py-3 text-sm transition-colors ${
                audience === value
                  ? "border-brand-dark-teal bg-brand-dark-teal/5 text-ink"
                  : "border-ink/15 text-ink-light hover:border-brand-dark-teal"
              }`}
            >
              <input
                type="radio"
                name="audience"
                value={value}
                checked={audience === value}
                onChange={() => setAudience(value)}
                className="accent-brand-dark-teal"
              />
              {label} ({counts[value]})
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-muted">
          &quot;Everyone with an account&quot; also includes expired, pending and unpaid
          accounts.
        </p>
      </fieldset>

      <FormField
        label="Subject"
        value={subject}
        maxLength={150}
        onChange={(event) => setSubject(event.target.value)}
        placeholder="Call for papers: SASS Conference 2027"
      />
      <TextAreaField
        label="Message"
        value={body}
        rows={10}
        maxLength={10_000}
        onChange={(event) => setBody(event.target.value)}
        placeholder="Write your news here. Leave an empty line between paragraphs."
        hint={'Each email starts with "Dear <member name>," and ends with the society\'s name. Web addresses become links.'}
      />

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy !== null}
          onClick={sendTest}
        >
          {busy === "test" ? "Sending..." : `Send a Test to ${adminEmail}`}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={busy !== null || recipients === 0}
          onClick={send}
        >
          {busy === "send"
            ? "Sending... (about 30 seconds)"
            : `Send to ${recipients} ${recipients === 1 ? "Person" : "People"}`}
        </Button>
      </div>
      <p className="text-xs text-ink-muted">
        Emails go out up to 50 at a time. If more people are waiting, the email appears
        below with a button to send the next 50. The email service sends at most 100
        emails a day on its free plan, so for a larger list, send the rest the next day.
      </p>
    </section>
  );
}
