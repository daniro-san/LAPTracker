// GET /img/avatar/[uid]: the player's photo, looked up in our own roster rows and fetched only from
// the photo host. The upstream URL never leaves the server (D22). No photo, or one that cannot be fetched:
// the drawn placeholder with 200 (issue 473); a malformed uid is still a 404. The drawn photo is kept across
// deployments (D182), so a CDN miss after a release reads it instead of fetching and drawing it again.
import { createHash } from "node:crypto";

import { getAppContext } from "@/lib/app-context";
import {
  AVATAR_CACHE,
  avatarSource,
  fetchImage,
  imageResponse,
  logImageFailure,
  notFoundImage,
  placeholderAvatar,
} from "@/lib/images";
import { findPhoto } from "@/lib/repo/alliance-snapshots";

import { resizedImage } from "../../resize";

/** Twice the largest drawn photo (56 px beside the player page title). */
const AVATAR_PX = 112;
/** A kept photo is fetched and drawn again in the background after a day, as long as the CDN keeps it (AVATAR_CACHE). */
const AVATAR_KEEP_S = 86_400;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ uid: string }> },
): Promise<Response> {
  const { uid } = await params;
  if (!/^\d{1,15}$/.test(uid)) return notFoundImage();
  const ctx = getAppContext();
  const { db, close } = ctx.openDb();
  try {
    const source = avatarSource((await findPhoto(db, Number(uid))).avatarUrl);
    if (!source) return placeholderAvatar();
    // A new photo has a new URL, so a new key; the key is its hash, never the URL (D22).
    const key = `avatar:${createHash("sha256").update(source).digest("hex")}`;
    const image = await ctx.imageCache.read(key, AVATAR_KEEP_S, async () => {
      const fetched = await fetchImage(source, ctx.fetch);
      if (!("body" in fetched)) {
        logImageFailure("/img/avatar", uid, fetched);
        // Thrown, so nothing is kept: the placeholder below, and the next request tries again.
        throw new Error("photo unavailable");
      }
      return (await resizedImage(fetched, AVATAR_PX, "cover")) ?? fetched;
    });
    return imageResponse(image, AVATAR_CACHE);
  } catch {
    return placeholderAvatar();
  } finally {
    await close();
  }
}
