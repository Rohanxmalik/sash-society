import { cachedCommitteePhoto } from "@/backend/committees/cached";
import { photoResponse } from "@/backend/committees/links";
import { safeLogValue } from "@/backend/safe-log";
import { isCommitteePerson } from "@/shared/committees";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  // Checked before the cache, so made-up ids cannot fill it.
  if (!isCommitteePerson(id)) return photoResponse(null);

  try {
    return photoResponse(await cachedCommitteePhoto(id));
  } catch (error) {
    console.error("Failed to load committee photo", { id, error: safeLogValue(error) });
    return new Response("Unavailable", { status: 503 });
  }
}
