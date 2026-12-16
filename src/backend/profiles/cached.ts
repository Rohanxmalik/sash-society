import { unstable_cache } from "next/cache";
import { getDb } from "@/backend/db";
import { MEMBERS_TAG } from "./cache-tag";
import { countActiveMembers, loadPublicPhoto } from "./public";

// A membership that lapses or is approved changes no profile, so these also
// refresh every hour on their own.
const HOUR = 60 * 60;

export const cachedMemberPhoto = unstable_cache(
  (userId: string) => loadPublicPhoto(getDb(), userId, new Date()),
  ["member-photo"],
  { tags: [MEMBERS_TAG], revalidate: HOUR }
);

export const cachedActiveMemberCount = unstable_cache(
  () => countActiveMembers(getDb(), new Date()),
  ["active-member-count"],
  { revalidate: HOUR }
);
