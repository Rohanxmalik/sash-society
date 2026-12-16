import { photoResponse } from "@/backend/committees/links";
import { cachedMemberPhoto } from "@/backend/profiles/cached";
import { safeLogValue } from "@/backend/safe-log";

// Account ids are letters, digits, "-" and "_". Anything else is refused before
// the cache, so made-up ids cannot fill it.
const USER_ID = /^[A-Za-z0-9_-]{1,64}$/;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!USER_ID.test(id)) return photoResponse(null);

  try {
    return photoResponse(await cachedMemberPhoto(id));
  } catch (error) {
    console.error("Failed to load member photo", { id, error: safeLogValue(error) });
    return new Response("Unavailable", { status: 503 });
  }
}
