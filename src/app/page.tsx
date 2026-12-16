import { connection } from "next/server";
import { cachedActiveMemberCount } from "@/backend/profiles/cached";
import { safeLogValue } from "@/backend/safe-log";
import { HeroBanner } from "@/frontend/components/home/hero-banner";
import { QuickLinks } from "@/frontend/components/home/quick-links";
import { FeaturedConference } from "@/frontend/components/home/featured-conference";
import { DarkCtaSection } from "@/frontend/components/home/dark-cta-section";
import { LeadershipCards } from "@/frontend/components/home/leadership-cards";
import { MembershipPreview } from "@/frontend/components/home/membership-preview";
import { homeStats } from "@/shared/home-stats";

async function activeMemberCount(): Promise<number | null> {
  try {
    return await cachedActiveMemberCount();
  } catch (error) {
    console.error("Failed to count active members", safeLogValue(error));
    return null;
  }
}

export default async function HomePage() {
  // Runs per request, so `next build` does not need the database. The count
  // itself comes from Next's cache and is read again at most once an hour.
  await connection();
  const stats = homeStats(await activeMemberCount());

  return (
    <>
      <HeroBanner stats={stats} />
      <QuickLinks />
      <FeaturedConference />
      <DarkCtaSection />
      <LeadershipCards />
      <MembershipPreview />
    </>
  );
}
