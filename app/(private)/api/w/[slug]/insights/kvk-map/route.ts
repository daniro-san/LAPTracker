// POST /api/w/[slug]/insights/kvk-map — one own member's timeline through one KvK (D163 amendment
// 2026-11-28f), for the map's sheet, in the officer's desk language. A POST, so the member's uid is never in
// an address. Officers only: same origin, JSON, an officer's session (401 signed_out; a member's session
// too, D105); 403 turned_off with Insights off (D126); 404 when the KvK is not one the map can open or no
// reading of it has the member. Never cached or logged; 0 upstream calls.
import { requireWorkspace } from "@/lib/private/access";
import { WORKSPACE_LANG_COOKIE } from "@/lib/private/cookies";
import { pickWorkspaceLanguage, WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import { featureOn } from "@/lib/private/features";
import {
  isSameOriginJson,
  NO_STORE,
  privateError,
  privately,
  requestCookies,
} from "@/lib/private/http";
import { kvkTimeline, timelineInput } from "@/lib/private/kvk-map";
import { timelineRows } from "@/lib/private/kvk-map-words";
import { SLUG } from "@/lib/private/sign-in";
import { withContext } from "@/lib/route";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  if (!SLUG.test(slug)) return privateError(404, "not_found");
  if (!isSameOriginJson(request)) return privateError(403, "forbidden");
  const parsed = timelineInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return privateError(400, "bad_request");
  return withContext("/api/w/[slug]/insights/kvk-map", slug, async (ctx, db) => {
    const now = ctx.now();
    const cookies = requestCookies(request);
    const access = await requireWorkspace(db, slug, cookies, now);
    if (!access.ok) return privateError(401, "signed_out");
    if (!featureOn(access, "insights")) return privateError(403, "turned_off");
    const zone = ctx.env.SERVER_TZ;
    const cfg = { zone, windowMin: ctx.env.SNAPSHOT_WINDOW_MIN };
    const steps = await privately("kvk_map.timeline", () =>
      kvkTimeline(db, access, now, cfg, parsed.data),
    );
    if (!steps) return privateError(404, "not_found");
    const language = pickWorkspaceLanguage(
      cookies.get(WORKSPACE_LANG_COOKIE)?.value,
      request.headers.get("accept-language"),
    );
    const rows = timelineRows(steps, { t: WORKSPACE_DICTIONARIES[language], language, zone });
    return Response.json({ rows }, { headers: NO_STORE });
  });
}
