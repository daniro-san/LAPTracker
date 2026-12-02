// POST /api/w/[slug]/map-plans — the desk's map plans (issue 1029, D176). Officers only (401 signed_out, D99;
// a member's session too, D105); then the `map-planner` flag (off: 404) and the Insights switch (D126); same
// origin and JSON (D71). Another workspace's plan is 404, as one that does not exist.
//   {action: "create", requestId, kind, name, from, server?}: a plan, empty or (from "places", issue 1092) with
//     a spot kept for each member at their newest last known place on one server (issue 1099); answers its id,
//     the same for a retry (D100). When the rule picks no server, it makes nothing and answers `choose`, the
//     servers to offer (empty when no place names one); the officer's pick comes back as `server`.
//   {action: "save", id, rev, name, items}: the name and the spots over version `rev`; 409 stale when another
//     officer saved first, 400 invalid when a spot is kept for someone not on the newest roster.
//   {action: "delete" | "undo", id, requestId}: the soft delete (D123), or the officer's own Undo of it.
// The lib calls run in `privately`, so an error leaves as a code; no plan, name or spot is logged.
import { isOn } from "@/lib/flags";
import { requireWorkspace } from "@/lib/private/access";
import { withActionEvent } from "@/lib/private/desk-action";
import { featureOn } from "@/lib/private/features";
import {
  isSameOriginJson,
  NO_STORE,
  privately,
  privateError,
  requestCookies,
} from "@/lib/private/http";
import { createMapPlan, removeMapPlan, saveMapPlan } from "@/lib/private/map-plan";
import { mapPlanInput } from "@/lib/private/map-plan-rules";
import { SLUG } from "@/lib/private/sign-in";
import { withContext } from "@/lib/route";

const STATUS = { not_found: 404, invalid: 400, stale: 409 } as const;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  if (!SLUG.test(slug)) return privateError(404, "not_found");
  if (!isSameOriginJson(request)) return privateError(403, "forbidden");
  const parsed = mapPlanInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return privateError(400, "bad_request");
  const input = parsed.data;
  const jar = requestCookies(request);
  return withContext("/api/w/[slug]/map-plans", slug, async (ctx, db) => {
    const now = ctx.now();
    const access = await requireWorkspace(db, slug, jar, now);
    if (!access.ok) return privateError(401, "signed_out");
    if (!(await isOn("map-planner"))) return privateError(404, "not_found");
    if (!featureOn(access, "insights")) return privateError(403, "turned_off");
    const ok = (body: object) => Response.json({ ok: true, ...body }, { headers: NO_STORE });
    if (input.action === "create") {
      const made = await privately("map_plan.create", () =>
        createMapPlan(db, access, input, now, ctx.env),
      );
      if ("choose" in made) return ok(made);
      return withActionEvent(ctx, access, "map_plan", "create", ok(made));
    }
    if (input.action === "save") {
      const saved = await privately("map_plan.save", () => saveMapPlan(db, access, input, now));
      if (!saved.ok) return privateError(STATUS[saved.code], saved.code);
      return withActionEvent(ctx, access, "map_plan", "save", ok({ rev: saved.rev }));
    }
    const done = await privately(`map_plan.${input.action}`, () =>
      removeMapPlan(db, access, input, now),
    );
    if (!done) return privateError(404, "not_found");
    const action = input.action === "undo" ? "undo_delete" : "delete";
    return withActionEvent(ctx, access, "map_plan", action, ok({}));
  });
}
