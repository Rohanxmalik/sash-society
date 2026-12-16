import { ACTIVE_MEMBERS_LABEL, siteConfig } from "./site-config";

export type Stat = { value: string; label: string };

// The homepage figures, with the live number of active members, or without that
// figure when the database could not be read.
export function homeStats(activeMembers: number | null): Stat[] {
  return siteConfig.stats.flatMap((stat) => {
    if (stat.label !== ACTIVE_MEMBERS_LABEL) return [stat];
    return activeMembers === null ? [] : [{ ...stat, value: String(activeMembers) }];
  });
}
