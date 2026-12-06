import { unstable_cache } from "next/cache";
import { getDb } from "@/backend/db";
import { safeLogValue } from "@/backend/safe-log";
import { COMMITTEES, type Committee } from "@/shared/committees";
import { COMMITTEES_TAG } from "./cache-tag";
import { loadCommitteePhoto, loadLinkedProfiles } from "./links";
import { resolveCommittee, type LinkedProfile } from "./resolve";

const cachedLinkedProfiles = unstable_cache(
  () => loadLinkedProfiles(getDb()),
  ["committee-profiles"],
  { tags: [COMMITTEES_TAG] }
);

export const cachedCommitteePhoto = unstable_cache(
  (personId: string) => loadCommitteePhoto(getDb(), personId),
  ["committee-photo"],
  { tags: [COMMITTEES_TAG] }
);

// If the database cannot be reached, the cards fall back to the committee lists
// rather than the page failing.
export async function getResolvedCommittees(): Promise<Committee[]> {
  let linked = new Map<string, LinkedProfile>();
  try {
    linked = new Map(await cachedLinkedProfiles());
  } catch (error) {
    console.error("Failed to load committee profiles", safeLogValue(error));
  }
  return COMMITTEES.map((committee) => ({
    ...committee,
    members: resolveCommittee(committee, linked),
  }));
}
