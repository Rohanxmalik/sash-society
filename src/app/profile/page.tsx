import type { Metadata } from "next";
import { isAdminEmail, requireSession } from "@/backend/auth/session";
import { isOnCommittee } from "@/backend/committees/links";
import { getDb } from "@/backend/db";
import {
  findLatestMembership,
  findPaymentForMembership,
  listMemberRegistrations,
} from "@/backend/members/repository";
import { displayStatus } from "@/backend/members/rules";
import { findPublicProfile, memberProfilePath } from "@/backend/profiles/public";
import { findProfile } from "@/backend/profiles/repository";
import { MembershipCard } from "@/frontend/components/profile/membership-card";
import { PhotoUploader } from "@/frontend/components/profile/photo-uploader";
import { ProfileForm } from "@/frontend/components/profile/profile-form";
import { SignOutButton } from "@/frontend/components/profile/sign-out-button";
import { Button } from "@/frontend/components/ui/button";
import { Card } from "@/frontend/components/ui/card";
import { Container } from "@/frontend/components/ui/container";
import { PageHero } from "@/frontend/components/ui/page-hero";
import { findEvent } from "@/shared/events";
import { findPlan } from "@/shared/plans";

export const metadata: Metadata = {
  title: "My Profile",
  robots: { index: false },
};

async function loadMembership(userId: string) {
  const db = getDb();
  const membership = await findLatestMembership(db, userId);
  if (!membership) return null;

  const payment = await findPaymentForMembership(db, membership.id);
  return {
    id: membership.id,
    planName: findPlan(membership.planSlug)?.name ?? membership.planSlug,
    status: displayStatus(membership, new Date()),
    memberNumber: membership.memberNumber,
    startsAt: membership.startsAt,
    expiresAt: membership.expiresAt,
    receiptPaymentId: payment?.paidAt ? payment.id : null,
  };
}

export default async function ProfilePage() {
  const { user } = await requireSession();
  const db = getDb();

  const [profile, membership, registrations, onCommittee, publicProfile] = await Promise.all([
    findProfile(db, user.id),
    loadMembership(user.id),
    listMemberRegistrations(db, user.id),
    isOnCommittee(db, user.id),
    findPublicProfile(db, user.id, new Date()),
  ]);

  return (
    <>
      <PageHero title="My Profile" subtitle={user.email} />

      <section className="py-16 lg:py-24">
        <Container>
          <div className="mx-auto max-w-3xl space-y-8">
            <MembershipCard membership={membership} />

            {registrations.length > 0 && (
              <Card hover={false} className="p-8">
                <h2 className="text-lg font-bold text-ink font-heading">
                  Event Registrations
                </h2>
                <ul className="mt-4 divide-y divide-ink/5">
                  {registrations.map((registration) => {
                    const event = findEvent(registration.eventId);
                    return (
                      <li
                        key={registration.id}
                        className="py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-medium text-ink">
                            {event?.shortTitle ?? event?.title ?? registration.eventId}
                          </p>
                          <p className="text-xs text-ink-muted">
                            {registration.registrationNumber}
                          </p>
                        </div>
                        <a
                          href={`/api/documents/receipt/${registration.paymentId}`}
                          className="text-sm text-brand-teal hover:underline"
                        >
                          Download Receipt
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}

            <Card hover={false} className="p-8">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-ink font-heading">Your Details</h2>
                {publicProfile && (
                  <a
                    href={memberProfilePath(user.id)}
                    className="text-sm font-medium text-brand-teal hover:underline"
                  >
                    View my public profile →
                  </a>
                )}
              </div>
              {onCommittee && (
                <p className="mb-5 text-sm text-ink-light">
                  You are on a SASS committee. Your photo, name, designation and
                  institution below also appear on the committee pages, and change
                  there when you save them here.
                </p>
              )}
              {profile && (
                <div className="mb-6">
                  <PhotoUploader initial={profile.photo} />
                </div>
              )}
              <ProfileForm
                initial={{
                  fullName: profile?.fullName ?? user.name,
                  phone: profile?.phone ?? "",
                  designation: profile?.designation ?? "",
                  institution: profile?.institution ?? "",
                  country: profile?.country ?? "",
                  bio: profile?.bio ?? "",
                  researchInterests: profile?.researchInterests ?? "",
                  website: profile?.website ?? "",
                  linkedin: profile?.linkedin ?? "",
                  twitter: profile?.twitter ?? "",
                  scholar: profile?.scholar ?? "",
                  education: profile?.education ?? "",
                  experience: profile?.experience ?? "",
                  publications: profile?.publications ?? "",
                  showInDirectory: profile?.showInDirectory ?? true,
                  showEmail: profile?.showEmail ?? false,
                }}
              />
            </Card>

            <div className="flex flex-wrap items-center gap-3">
              <SignOutButton />
              {isAdminEmail(user.email) && (
                <Button href="/admin" variant="secondary" size="sm">
                  Admin Panel
                </Button>
              )}
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
