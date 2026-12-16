import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache, type ReactNode } from "react";
import { ArrowLeft, Globe, GraduationCap, Mail, MapPin } from "lucide-react";
import { getSession } from "@/backend/auth/session";
import { getDb } from "@/backend/db";
import { findPublicProfile, memberPhotoUrl } from "@/backend/profiles/public";
import { MemberAvatar } from "@/frontend/components/membership/member-avatar";
import { Badge } from "@/frontend/components/ui/badge";
import { Button } from "@/frontend/components/ui/button";
import { Container } from "@/frontend/components/ui/container";
import { SocialIcon, type SocialNetwork } from "@/frontend/components/ui/social-icon";
import { DEFAULT_DESIGNATION, memberTypeOf } from "@/shared/plans";

type Params = { params: Promise<{ id: string }> };

const loadProfile = cache(async (id: string) => {
  // Runs per request, so `next build` does not need the database.
  await connection();
  return findPublicProfile(getDb(), id, new Date());
});

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const profile = await loadProfile((await params).id);
  if (!profile) return { title: "Member not found" };
  return {
    title: profile.fullName,
    description: [profile.designation, profile.institution].filter(Boolean).join(", "),
  };
}

// Saved addresses are checked when a profile is saved; this also keeps out any
// older value that is not a web address.
const webLink = (value: string | null) =>
  value && /^https?:\/\//i.test(value) ? value : null;

const interestsOf = (value: string | null) =>
  (value ?? "")
    .split(/[,;\n]/)
    .map((interest) => interest.trim())
    .filter(Boolean);

function LinkPill({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-sm font-medium text-white hover:bg-white hover:text-brand-dark-teal transition-colors"
    >
      {children}
      {label}
    </a>
  );
}

function Section({ title, text }: { title: string; text: string | null }) {
  if (!text?.trim()) return null;
  return (
    <section className="border-t border-ink/10 pt-8 first:border-t-0 first:pt-0">
      <h2 className="text-sm font-bold uppercase tracking-wider text-brand-dark-teal">{title}</h2>
      <p className="mt-3 whitespace-pre-line leading-relaxed text-ink-light">{text}</p>
    </section>
  );
}

export default async function MemberProfilePage({ params }: Params) {
  const { id } = await params;
  const [profile, session] = await Promise.all([loadProfile(id), getSession()]);
  if (!profile) notFound();

  const designation = profile.designation === DEFAULT_DESIGNATION ? "" : profile.designation;
  const interests = interestsOf(profile.researchInterests);
  const isOwn = session?.user.id === profile.userId;
  const links: { network: SocialNetwork | null; label: string; href: string | null }[] = [
    { network: "linkedin", label: "LinkedIn", href: webLink(profile.linkedin) },
    { network: "x", label: "X", href: webLink(profile.twitter) },
    { network: null, label: "Google Scholar / ORCID", href: webLink(profile.scholar) },
    { network: null, label: "Website", href: webLink(profile.website) },
  ];
  const hasBackground = [
    profile.bio,
    profile.education,
    profile.experience,
    profile.publications,
  ].some((text) => text?.trim());

  return (
    <>
      <section className="bg-brand-dark-teal relative overflow-hidden pt-32 pb-16 lg:pt-40 lg:pb-20">
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-1/2 -right-1/4 w-[600px] h-[600px] rounded-full border border-white/5" />
          <div className="absolute -bottom-1/3 -left-1/4 w-[400px] h-[400px] rounded-full bg-brand-gold/5 blur-3xl" />
        </div>
        <Container className="relative z-10">
          <Link
            href="/membership/members"
            className="inline-flex items-center gap-2 text-sm text-white/70 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Members Directory
          </Link>
          <div className="mt-8 flex flex-col gap-8 sm:flex-row sm:items-end">
            <MemberAvatar
              name={profile.fullName}
              photoUrl={
                profile.photoVersion === null
                  ? null
                  : memberPhotoUrl(profile.userId, profile.photoVersion)
              }
              sizes="208px"
              className="w-40 h-40 sm:w-52 sm:h-52 shrink-0 rounded-lg border-4 border-white/10 shadow-xl"
              initialsClassName="text-5xl"
            />
            <div>
              <Badge variant="gold">{memberTypeOf(profile.planSlug)}</Badge>
              <h1 className="mt-4 text-3xl font-black tracking-tight text-white sm:text-4xl lg:text-5xl font-heading">
                {profile.fullName}
              </h1>
              {designation && (
                <p className="mt-3 text-lg font-medium text-brand-gold">{designation}</p>
              )}
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/80">
                {profile.institution && (
                  <span className="inline-flex items-center gap-2">
                    <GraduationCap className="w-4 h-4" /> {profile.institution}
                  </span>
                )}
                {profile.country && (
                  <span className="inline-flex items-center gap-2">
                    <MapPin className="w-4 h-4" /> {profile.country}
                  </span>
                )}
                {profile.memberSince && (
                  <span>Member since {profile.memberSince.getFullYear()}</span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            {links.map(({ network, label, href }) =>
              href ? (
                <LinkPill key={label} href={href} label={label}>
                  {network ? (
                    <SocialIcon network={network} className="w-4 h-4" />
                  ) : (
                    <Globe className="w-4 h-4" />
                  )}
                </LinkPill>
              ) : null
            )}
            {profile.email && session && (
              <a
                href={`mailto:${profile.email}`}
                className="inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-sm font-medium text-white hover:bg-white hover:text-brand-dark-teal transition-colors"
              >
                <Mail className="w-4 h-4" /> {profile.email}
              </a>
            )}
            {profile.email && !session && (
              <Link
                href={`/login?next=${encodeURIComponent(`/membership/members/${profile.userId}`)}`}
                className="inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-sm font-medium text-white/80 hover:bg-white hover:text-brand-dark-teal transition-colors"
              >
                <Mail className="w-4 h-4" /> Log in to see email
              </Link>
            )}
          </div>
        </Container>
      </section>

      <section className="py-16 lg:py-24">
        <Container>
          <div className="mx-auto max-w-3xl space-y-8">
            {isOwn && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand-gold/30 bg-cream p-4 text-sm text-ink-light">
                <span>This is how other people see your profile.</span>
                <Button href="/profile" size="sm" variant="secondary">
                  Edit My Profile
                </Button>
              </div>
            )}

            {interests.length > 0 && (
              <section>
                <h2 className="text-sm font-bold uppercase tracking-wider text-brand-dark-teal">
                  Research Interests
                </h2>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {interests.map((interest) => (
                    <li key={interest}>
                      <Badge variant="outline" className="normal-case tracking-normal text-sm">
                        {interest}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="space-y-8">
              <Section title="About" text={profile.bio} />
              <Section title="Education" text={profile.education} />
              <Section title="Experience" text={profile.experience} />
              <Section title="Publications" text={profile.publications} />
            </div>

            {!hasBackground && interests.length === 0 && (
              <p className="text-center text-ink-muted">
                {profile.fullName} has not added more details yet.
              </p>
            )}
          </div>
        </Container>
      </section>
    </>
  );
}
