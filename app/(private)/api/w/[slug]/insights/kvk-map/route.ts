// /api/w/[slug]/insights/kvk-map — the open KvK map's own requests (D163 amendment 2026-11-28f), in the
// officer's desk language, so a check never reloads Insights.
// GET ?part=list: the KvK's readings with no member; ?part=card: the whole card, or the same readings and no
// map when the one asked for is not there. The rest of the query is the page's own (`mapEvent`, `reading`,
// the other levels), read as the page reads it; its links go to the page the map is on (`mapPage`: the
// debrief with the `kvk-map-a2` flag, issue 1088). 404 with nothing to show.
// POST: one own member's timeline through one KvK, with their last known places (issue 972) and their trail on
// the true-scale map (issue 1044); a POST, so the uid is never in an address. Same origin,
// JSON; 404 when the KvK is not one the map can open or no reading of it has the member; 409 changed when
// the stored readings are not the open map's (`version`); 429 rate_limited.
// Both: officers only (401 signed_out; a member's session too, D105), own alliance, 403 turned_off with
// Insights off (D126). Never cached or logged; 0 upstream calls.
import { listModel, mapPage, openModel } from "@/app/(private)/_ui/kvk-map-card-data";
import type { AppContext } from "@/lib/app-context";
import type { Db } from "@/lib/db";
import { flagsOf } from "@/lib/flags";
import { requireWorkspace, type WorkspaceAccess } from "@/lib/private/access";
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
import { levelsOf } from "@/lib/private/insights-days-words";
import {
  askedOf,
  kvkMapList,
  kvkMapView,
  kvkTimeline,
  timelineAllowed,
  timelineInput,
} from "@/lib/private/kvk-map";
import { placeItems, timelineRows, whenIn } from "@/lib/private/kvk-map-words";
import { trailOf } from "@/lib/private/kvk-mud";
import { SLUG } from "@/lib/private/sign-in";
import { withContext } from "@/lib/route";

type Params = { params: Promise<{ slug: string }> };

/** What both methods need once the officer may see Insights. */
interface Desk {
  db: Db;
  access: WorkspaceAccess;
  now: Date;
  env: AppContext["env"];
  language: ReturnType<typeof pickWorkspaceLanguage>;
}

/** Runs `answer` for an officer of the workspace with Insights on. */
const forOfficer = (request: Request, slug: string, answer: (desk: Desk) => Promise<Response>) =>
  withContext("/api/w/[slug]/insights/kvk-map", slug, async (ctx, db) => {
    const now = ctx.now();
    const cookies = requestCookies(request);
    const access = await requireWorkspace(db, slug, cookies, now);
    if (!access.ok) return privateError(401, "signed_out");
    if (!featureOn(access, "insights")) return privateError(403, "turned_off");
    const language = pickWorkspaceLanguage(
      cookies.get(WORKSPACE_LANG_COOKIE)?.value,
      request.headers.get("accept-language"),
    );
    return answer({ db, access, now, env: ctx.env, language });
  });

const configOf = (env: Desk["env"]) => ({
  zone: env.SERVER_TZ,
  windowMin: env.SNAPSHOT_WINDOW_MIN,
  everyMin: env.SAMPLE_EVERY_MIN,
});

export async function GET(request: Request, { params }: Params): Promise<Response> {
  const { slug } = await params;
  if (!SLUG.test(slug)) return privateError(404, "not_found");
  const query = Object.fromEntries(new URL(request.url).searchParams);
  if (query.part !== "list" && query.part !== "card") return privateError(400, "bad_request");
  return forOfficer(request, slug, async ({ db, access, now, env, language }) => {
    const levels = levelsOf(query);
    const cfg = configOf(env);
    const t = WORKSPACE_DICTIONARIES[language];
    const trueScale = (await flagsOf(env)).has("kvk-map-a2");
    const context = { slug, page: mapPage(slug, trueScale), levels, t, language, zone: cfg.zone };
    const body = await privately("kvk_map.check", async () => {
      if (query.part === "list") {
        const list = await kvkMapList(db, access, now, cfg, askedOf(levels));
        return list && listModel(list, context);
      }
      return openModel(await kvkMapView(db, access, now, cfg, askedOf(levels)), context);
    });
    return body ? Response.json(body, { headers: NO_STORE }) : privateError(404, "not_found");
  });
}

export async function POST(request: Request, { params }: Params): Promise<Response> {
  const { slug } = await params;
  if (!SLUG.test(slug)) return privateError(404, "not_found");
  if (!isSameOriginJson(request)) return privateError(403, "forbidden");
  const parsed = timelineInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return privateError(400, "bad_request");
  return forOfficer(request, slug, async ({ db, access, now, env, language }) => {
    if (!(await timelineAllowed(db, access, now))) return privateError(429, "rate_limited");
    const cfg = configOf(env);
    const timeline = await privately("kvk_map.timeline", () =>
      kvkTimeline(db, access, now, cfg, parsed.data),
    );
    if (!timeline) return privateError(404, "not_found");
    if (timeline === "changed") return privateError(409, "changed");
    const words = { t: WORKSPACE_DICTIONARIES[language], language, zone: cfg.zone };
    const rows = timelineRows(timeline.steps, words);
    const places = placeItems(timeline.steps, timeline.history, words);
    const trail = trailOf(timeline.history, timeline.steps).map(({ at, ...p }) => ({
      ...p,
      time: whenIn(cfg.zone, language, at).time,
    }));
    return Response.json({ rows, places, trail }, { headers: NO_STORE });
  });
}
