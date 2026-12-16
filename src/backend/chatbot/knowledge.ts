import { COMMITTEES } from "@/shared/committees";
import { isOptionOpen, previousEvents, upcomingEvents } from "@/shared/events";
import { formatMoney } from "@/shared/money";
import { membershipPlans, periodLabel } from "@/shared/plans";
import { siteConfig } from "@/shared/site-config";
import type { Event } from "@/shared/types";

// One answerable piece of the website. `tags` are extra search words a visitor
// might use that the text itself does not contain.
export type Chunk = {
  id: string;
  title: string;
  text: string;
  href: string;
  tags?: string;
};

const CHARGE_NOTE =
  "Members also pay Razorpay's payment charge on top, so the society receives the full fee: 2% + GST for rupee payments, 3% + GST for US dollar payments.";

const planChunks = (): Chunk[] =>
  membershipPlans.map((plan) => ({
    id: `plan-${plan.slug}`,
    title: plan.name,
    href: "/membership",
    tags: "fee price cost membership join plan",
    text: [
      `${plan.name}: ${formatMoney(plan.amountMinor, plan.currency)} (${periodLabel(plan.period)}).`,
      `Who can join: ${plan.eligibility}.`,
      `Includes: ${plan.features.join("; ")}.`,
      plan.requiresApproval
        ? "This plan needs committee approval after payment. If it is not approved, the membership fee is refunded."
        : "The membership starts as soon as the payment succeeds, and the certificate and receipt are emailed.",
      CHARGE_NOTE,
    ].join(" "),
  }));

const plansOverview = (): Chunk => ({
  id: "plans-overview",
  title: "Membership plans and fees",
  href: "/membership",
  tags: "all plans list overview fees prices types options",
  text: `Membership plans: ${membershipPlans
    .map((plan) => `${plan.name} ${formatMoney(plan.amountMinor, plan.currency)} (${periodLabel(plan.period)})`)
    .join("; ")}. Ordinary and Life (Abroad) need committee approval. ${CHARGE_NOTE}`,
});

const registrationText = (event: Event, now: Date) => {
  const options = event.registration?.options ?? [];
  if (options.length === 0) return "";
  const lines = options.map((option) =>
    isOptionOpen(option, now)
      ? `${option.label}: ${formatMoney(option.amountMinor, option.currency)}, open until ${option.closesAt.slice(0, 10)}.`
      : `${option.label}: ${formatMoney(option.amountMinor, option.currency)}, registration closed.`
  );
  const anyOpen = options.some((option) => isOptionOpen(option, now));
  const closedNote = anyOpen
    ? ""
    : ` Website registration is closed; email ${siteConfig.email} for registration details.`;
  return ` Registration: ${lines.join(" ")}${closedNote}`;
};

const eventChunks = (now: Date): Chunk[] => [
  ...upcomingEvents.map((event) => ({
    id: `event-${event.id}`,
    title: event.shortTitle ?? event.title,
    href: `/conferences/${event.id}`,
    tags: "conference event upcoming register registration venue date",
    text:
      `${event.title}. Theme: ${event.theme}. Dates: ${event.dateLabel ?? event.date}. ` +
      `Location: ${event.location} (${event.format}).${registrationText(event, now)}`,
  })),
  {
    id: "events-previous",
    title: "Previous conferences",
    href: "/conferences/chronology",
    tags: "past earlier history conference",
    text: `Previous SASS conferences: ${previousEvents
      .map((event) => `${event.title} (${event.dateLabel ?? event.date}, ${event.location})`)
      .join("; ")}. Photos are in the conference gallery at /conferences/gallery.`,
  },
];

const committeeChunks = (): Chunk[] =>
  COMMITTEES.map((committee) => {
    const people = committee.titleIsRole
      ? committee.members.map((member) => `${member.title}: ${member.name}`)
      : committee.members.map((member) => member.name);
    return {
      id: `committee-${committee.id}`,
      title: committee.title,
      href: `/committees/${committee.id}`,
      tags: committee.titleIsRole
        ? "office bearer president secretary treasurer who runs committee"
        : "committee member",
      text: `${committee.title}: ${committee.subtitle} ${people.join("; ")}.`,
    };
  });

const siteChunks = (): Chunk[] => [
  {
    id: "about",
    title: `About ${siteConfig.shortName}`,
    href: "/about",
    tags: "about society mission what is sass",
    text: `${siteConfig.name} (${siteConfig.shortName}): ${siteConfig.tagline}. ${siteConfig.mission}`,
  },
  {
    id: "contact",
    title: "Contact the society",
    href: "/contact",
    tags: "contact email address phone call reach write message office",
    text:
      `Email: ${siteConfig.email}. Phone: ${siteConfig.phones.join(", ")}. ` +
      `Address: ${siteConfig.address}. You can also send a message from the Contact page.`,
  },
];

// Written from how the site works (docs/TECHNICAL.md). Keep in step with it.
const FAQS: Chunk[] = [
  {
    id: "faq-join",
    title: "How to become a member",
    href: "/membership",
    tags: "join become member signup sign up register apply how",
    text: "Open the Membership page and choose a plan. Sign up with your name, phone and email; a 6-digit code is emailed to confirm your address. Then pay securely through Razorpay. Your receipt, and your certificate once the membership is active, arrive by email.",
  },
  {
    id: "faq-approval",
    title: "Plans that need approval",
    href: "/membership",
    tags: "approval pending approve reject ordinary abroad waiting",
    text: "Ordinary Membership and Life Membership (Abroad) are reviewed by the committee after payment. You get a receipt straight away and your status shows as pending approval. If approved, your member number and certificate are emailed. If not, the membership fee is refunded; the small payment charge is kept by Razorpay.",
  },
  {
    id: "faq-login",
    title: "Logging in and forgotten passwords",
    href: "/login",
    tags: "login log sign signin forgot password reset account access code",
    text: "Log in at /login. If you forgot your password, use Forgot password at /forgot-password and a reset link is emailed to you. Members added by the society should also use Forgot password with the email address the society has on record. If a code or link does not arrive, check your spam folder.",
  },
  {
    id: "faq-certificate",
    title: "Membership certificate and receipts",
    href: "/profile",
    tags: "certificate receipt download invoice proof membership card",
    text: "Log in and open My Profile to download your membership certificate and payment receipts at any time. The certificate uses the name in your profile, so to correct a spelling, edit your name in My Profile and download it again.",
  },
  {
    id: "faq-profile",
    title: "Updating your profile and the members directory",
    href: "/profile",
    tags: "profile photo update edit change designation institution directory privacy",
    text: "In My Profile you can update your photo, name, designation, institution, bio, research interests and links, then press Save Profile. The members directory at /membership/members shows active members; phone numbers are never shown, and your email appears only if you choose to show it, and only to logged-in visitors. You can also hide yourself from the directory.",
  },
  {
    id: "faq-renewal",
    title: "Renewals and expiry",
    href: "/membership",
    tags: "renew renewal expire expiry expired reminder annual",
    text: `Annual and 4-year memberships expire at the end of their period. The society emails a reminder 30 days before expiry. For help with a renewal, email ${siteConfig.email}.`,
  },
  {
    id: "faq-journal-submit",
    title: "Submitting a paper to the journal",
    href: "/journal/submit",
    tags: "submit paper article manuscript publish journal upload research",
    text: "Active members can submit a paper at /journal/submit. Upload a PDF or Word (.docx) file of up to 10 MB; older .doc files are not accepted. Each member can have up to 5 papers under review. The society reviews each submission and emails you the outcome.",
  },
  {
    id: "faq-journal-read",
    title: "Reading journal papers",
    href: "/journal/archive",
    tags: "read journal archive papers issues download publication",
    text: "Published papers are listed at /journal and /journal/archive. Anyone can see the list; opening a paper needs a free account login.",
  },
  {
    id: "faq-event-register",
    title: "Registering for an event",
    href: "/events/upcoming",
    tags: "event register registration conference attend participate",
    text: "Register from the event's page while its registration is open; no account is needed. You get an email confirmation with a registration number and receipt.",
  },
  {
    id: "faq-payments",
    title: "Payment methods and charges",
    href: "/membership",
    tags: "pay payment upi card net banking razorpay charge fee gst failed",
    text: `Payments go through Razorpay, which accepts UPI, cards and net banking; members abroad pay in US dollars by card. ${CHARGE_NOTE} If money left your account but nothing appears on the site within 15 minutes, email ${siteConfig.email} with the payment details.`,
  },
  {
    id: "faq-policies",
    title: "Policies",
    href: "/refund-policy",
    tags: "refund policy terms privacy delivery cancellation",
    text: "The Refund Policy is at /refund-policy, the Terms and Conditions at /terms, the Privacy Policy at /privacy and the Delivery Policy at /delivery-policy.",
  },
  {
    id: "faq-pages",
    title: "Other pages",
    href: "/about",
    tags: "award constitution publication workshop guideline gallery career",
    text: "Other pages: Lifetime Achievement Awards at /achievement-awards, the Constitution at /constitution, Network and Publications at /network-publications, Student Career at /student-career, conference guidelines at /conferences/guidelines, workshops at /conferences/workshops and the photo gallery at /conferences/gallery.",
  },
];

export function buildKnowledge(now: Date): Chunk[] {
  return [...siteChunks(), plansOverview(), ...planChunks(), ...eventChunks(now), ...committeeChunks(), ...FAQS];
}
