import { clientConfig } from "@/shared/client-config";
import { formatDateIndia } from "@/shared/dates";
import { formatMoney, type Currency } from "@/shared/money";
import { siteConfig } from "@/shared/site-config";
import type { Email, EmailAttachment } from "./sender";

const { society, emails } = clientConfig;

const HTML_ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);

type EmailContent = {
  to: string;
  subject: string;
  paragraphs: string[];
  listTitle?: string;
  list?: string[];
  action?: { label: string; url: string };
  footnote?: string;
  attachments?: EmailAttachment[];
  replyTo?: string;
};

function compose({
  to,
  subject,
  paragraphs,
  listTitle,
  list = [],
  action,
  footnote,
  attachments,
  replyTo,
}: EmailContent): Email {
  const text = [
    ...paragraphs,
    ...(listTitle ? [listTitle] : []),
    ...(list.length ? [list.map((item) => `- ${item}`).join("\n")] : []),
    ...(action ? [`${action.label}: ${action.url}`] : []),
    ...(footnote ? [footnote] : []),
    society.name,
  ].join("\n\n");

  const html = [
    ...paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`),
    ...(listTitle ? [`<p><strong>${escapeHtml(listTitle)}</strong></p>`] : []),
    ...(list.length
      ? [`<ul>${list.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`]
      : []),
    ...(action
      ? [`<p><a href="${escapeHtml(action.url)}">${escapeHtml(action.label)}</a></p>`]
      : []),
    ...(footnote ? [`<p><small>${escapeHtml(footnote)}</small></p>`] : []),
    `<p>${escapeHtml(society.name)}</p>`,
  ].join("\n");

  return { to, subject, text, html, attachments, replyTo };
}

export function signupCodeEmail(to: string, code: string): Email {
  return compose({
    to,
    subject: `${code} is your ${society.shortName} code`,
    paragraphs: [
      `Your ${society.shortName} verification code is ${code}.`,
      "It expires in 10 minutes.",
    ],
    footnote: "If you did not ask for this code, you can ignore this email.",
  });
}

export function passwordResetEmail(to: string, url: string): Email {
  return compose({
    to,
    subject: "Reset your password",
    paragraphs: ["We received a request to reset your password."],
    action: { label: "Choose a new password", url },
    footnote:
      "This link expires in 1 hour. If you did not ask for it, you can ignore this email.",
  });
}

export function welcomeMemberEmail({
  to,
  name,
  planName,
  memberNumber,
  expiresAt,
  profileUrl,
  attachments,
}: {
  to: string;
  name: string;
  planName: string;
  memberNumber: string;
  expiresAt: Date | null;
  profileUrl: string;
  attachments: EmailAttachment[];
}): Email {
  return compose({
    to,
    subject: `Welcome to the ${society.name}`,
    paragraphs: [
      `Dear ${name},`,
      `Congratulations and welcome to the ${society.name}. Your ${planName} is now active.`,
      `Member number: ${memberNumber}${
        expiresAt ? `. Valid until ${formatDateIndia(expiresAt)}.` : "."
      }`,
    ],
    listTitle: "What to expect",
    list: emails.memberWhatToExpect,
    action: { label: "View your profile", url: profileUrl },
    attachments,
  });
}

// Sent once to members carried over from the old list. They have no password
// yet, so the link opens "Forgot password" with their address filled in.
export function memberInvitationEmail({
  to,
  name,
  planName,
  memberNumber,
  expiresAt,
  siteUrl,
}: {
  to: string;
  name: string;
  planName: string;
  memberNumber: string | null;
  expiresAt: Date | null;
  siteUrl: string;
}): Email {
  const validity = expiresAt
    ? `Valid until ${formatDateIndia(expiresAt)}.`
    : "This is a life membership.";

  return compose({
    to,
    subject: `Your ${society.shortName} membership is now online`,
    paragraphs: [
      `Dear ${name},`,
      `The ${society.name} now runs its memberships through its website, ${new URL(siteUrl).host}. Your ${planName} has been carried over, so there is nothing to pay and no need to register again.`,
      memberNumber ? `Member number: ${memberNumber}. ${validity}` : validity,
      `To sign in for the first time, open the link below and ask for a password link for this email address, ${to}. Then choose your password and log in with this same address.`,
    ],
    action: {
      label: "Choose your password",
      url: `${siteUrl}/forgot-password?email=${encodeURIComponent(to)}`,
    },
    listTitle: "Once you are logged in, click My Profile at the top of any page. There you can",
    list: emails.invitationWhatYouCanDo,
    footnote: `Your membership type and date of joining cannot be changed online. If either is wrong, please write to ${siteConfig.email}. Please always sign in with this email address: signing up again with a different address creates a new, unpaid membership.`,
  });
}

export function applicationReceivedEmail({
  to,
  name,
  planName,
  attachments,
}: {
  to: string;
  name: string;
  planName: string;
  attachments: EmailAttachment[];
}): Email {
  return compose({
    to,
    subject: `We have received your ${planName} application`,
    paragraphs: [
      `Dear ${name},`,
      `Thank you for applying for ${planName} of the ${society.name}.`,
    ],
    listTitle: "What to expect",
    list: emails.approvalWhatToExpect,
    attachments,
  });
}

export interface Refund {
  amountMinor: number;
  // What is kept: the payment charge, and the GST on it if any.
  chargeMinor: number;
  currency: Currency;
  withGst: boolean;
}

function refundSentence(refund: Refund | null) {
  if (!refund) {
    return "We will refund your membership fee and confirm once it has been processed.";
  }

  const fee = refund.withGst ? "membership fee and GST" : "membership fee";
  const refunded = `Your ${fee} of ${formatMoney(refund.amountMinor, refund.currency)} has been refunded and should reach you within 5-7 working days.`;
  if (refund.chargeMinor === 0) return refunded;

  return `${refunded} The ${formatMoney(refund.chargeMinor, refund.currency)} payment charge added at checkout is not refundable, as Razorpay keeps its fee.`;
}

export function membershipRejectedEmail({
  to,
  name,
  planName,
  refund,
}: {
  to: string;
  name: string;
  planName: string;
  refund: Refund | null;
}): Email {
  return compose({
    to,
    subject: `Your ${planName} application`,
    paragraphs: [
      `Dear ${name},`,
      `We regret that your application for ${planName} was not approved.`,
      refundSentence(refund),
      `Please write to ${society.email} if you have any questions.`,
    ],
  });
}

export function renewalReminderEmail({
  to,
  name,
  planName,
  expiresAt,
  renewUrl,
}: {
  to: string;
  name: string;
  planName: string;
  expiresAt: Date;
  renewUrl: string;
}): Email {
  return compose({
    to,
    subject: `Your ${society.shortName} membership expires soon`,
    paragraphs: [
      `Dear ${name},`,
      `Your ${planName} expires on ${formatDateIndia(expiresAt)}.`,
    ],
    action: { label: "Renew your membership", url: renewUrl },
  });
}

export function eventConfirmationEmail({
  to,
  name,
  eventTitle,
  eventDate,
  eventLocation,
  optionLabel,
  registrationNumber,
  keyDates,
  attachments,
}: {
  to: string;
  name: string;
  eventTitle: string;
  eventDate: string;
  eventLocation: string;
  optionLabel: string;
  registrationNumber: string;
  keyDates: { label: string; date: string }[];
  attachments: EmailAttachment[];
}): Email {
  return compose({
    to,
    subject: `Registration confirmed: ${eventTitle}`,
    paragraphs: [
      `Dear ${name},`,
      `Congratulations, your registration for the ${eventTitle} is confirmed.`,
      `Registration number: ${registrationNumber}. Attending: ${optionLabel}. ${eventDate}, ${eventLocation}.`,
    ],
    listTitle: "What to expect",
    list: [
      ...emails.eventWhatToExpect,
      ...keyDates.map(({ label, date }) => `${label}: ${date}`),
    ],
    footnote: `For questions, write to ${society.email}.`,
    attachments,
  });
}

export function contactMessageEmail({
  to,
  firstName,
  lastName,
  email,
  subject,
  message,
}: {
  to: string;
  firstName: string;
  lastName: string;
  email: string;
  subject: string;
  message: string;
}): Email {
  return compose({
    to,
    subject: `Website message: ${subject}`,
    paragraphs: [`From ${firstName} ${lastName} (${email})`, message],
    replyTo: email,
  });
}

export function submissionReceivedEmail({
  to,
  name,
  title,
}: {
  to: string;
  name: string;
  title: string;
}): Email {
  return compose({
    to,
    subject: "We have received your journal submission",
    paragraphs: [
      `Dear ${name},`,
      `Thank you for submitting "${title}" to Explorations, the journal of the ${society.name}.`,
      "The committee will review it, and we will email you the outcome.",
    ],
    footnote: `For questions, write to ${society.email}.`,
  });
}

export function newSubmissionEmail({
  to,
  authorName,
  authorEmail,
  title,
  reviewUrl,
}: {
  to: string;
  authorName: string;
  authorEmail: string;
  title: string;
  reviewUrl: string;
}): Email {
  return compose({
    to,
    subject: `New journal submission: ${title}`,
    paragraphs: [
      `${authorName} (${authorEmail}) has submitted "${title}".`,
    ],
    action: { label: "Review it in the admin panel", url: reviewUrl },
    replyTo: authorEmail,
  });
}

export function paperPublishedEmail({
  to,
  name,
  title,
  url,
}: {
  to: string;
  name: string;
  title: string;
  url: string;
}): Email {
  return compose({
    to,
    subject: `Your work has been published: ${title}`,
    paragraphs: [
      `Dear ${name},`,
      `Congratulations, "${title}" has been approved and published in Explorations.`,
    ],
    action: { label: "View the journal", url },
    footnote: `For questions, write to ${society.email}.`,
  });
}

export function paperNotAcceptedEmail({
  to,
  name,
  title,
  reason,
}: {
  to: string;
  name: string;
  title: string;
  reason: string | null;
}): Email {
  return compose({
    to,
    subject: `Your journal submission: ${title}`,
    paragraphs: [
      `Dear ${name},`,
      `Thank you for submitting "${title}". After review, the committee has not accepted it for publication.`,
      ...(reason ? [`The committee's comment: ${reason}`] : []),
    ],
    footnote: `For questions, write to ${society.email}.`,
  });
}

// Escaped first, so the message cannot add its own HTML; then web addresses
// become links and single line breaks are kept.
const WEB_ADDRESS = /\bhttps?:\/\/(?:(?!&quot;|&#39;|&lt;|&gt;)[^\s<>"'])+/g;
function linkify(escaped: string) {
  return escaped.replace(WEB_ADDRESS, (match) => {
    // Punctuation after an address ends the sentence, not the address.
    const url = match.replace(/[.,;:!?)]+$/, "");
    return `<a href="${url}">${url}</a>${match.slice(url.length)}`;
  });
}

// An email an admin writes for all members, such as news or a call for papers.
export function announcementEmail({
  to,
  name,
  subject,
  body,
}: {
  to: string;
  name: string;
  subject: string;
  body: string;
}): Email {
  const paragraphs = [
    `Dear ${name},`,
    ...body
      .replace(/\r\n/g, "\n")
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean),
  ];
  const footnote = `You are receiving this email as a member of the ${society.name}. To reply, write to ${siteConfig.email}.`;

  const text = [...paragraphs, footnote, society.name].join("\n\n");
  const html = [
    ...paragraphs.map(
      (paragraph) => `<p>${linkify(escapeHtml(paragraph)).replace(/\n/g, "<br>")}</p>`
    ),
    `<p><small>${escapeHtml(footnote)}</small></p>`,
    `<p>${escapeHtml(society.name)}</p>`,
  ].join("\n");

  return { to, subject, text, html, replyTo: siteConfig.email };
}
