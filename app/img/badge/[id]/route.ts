// GET /img/badge/[id]: an alliance's preset emblem (101–110) from the tracker site, cached for good (D22). Since
// D182 the build writes each badge as a static file and next.config.ts rewrites this address onto it, so this
// route answers only an id whose file the build could not make.
import { getAppContext } from "@/lib/app-context";
import { BADGE_CACHE } from "@/lib/badges";
import { imageResponse, logImageFailure, notFoundImage } from "@/lib/images";

import { drawBadge } from "../../badge";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  const ctx = getAppContext();
  const badge = /^\d{3}$/.test(id)
    ? await drawBadge(Number(id), ctx.env.LAP_SITE_BASE_URL, ctx.fetch)
    : null;
  if (!badge) return notFoundImage();
  if (!("body" in badge)) {
    logImageFailure("/img/badge", id, badge);
    return notFoundImage();
  }
  return imageResponse(badge, BADGE_CACHE);
}
