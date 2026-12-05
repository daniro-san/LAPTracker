// POST /api/w/[slug]/war-room — the war room's membership (issue 1029, D187). Officers only (401 signed_out,
// D99; a member's session too, D105; a read-only seat 403, D181); then the `war-room` flag (off: 404) and the
// Insights switch (D126); same origin and JSON (D71). Every write is the viewer's own alliance's:
//   {action: "start", target, requestId}: a new room, the viewer's alliance in, `target` invited; its id, the
//     same for a repeat (D100).
//   {action: "invite", room, target}: invites a tracked alliance; 409 full at the cap of 10, taken when it is
//     already invited or in.
//   {action: "accept" | "decline", room}: the viewer's alliance answers its invite.
//   {action: "leave", room}: the viewer's alliance leaves at once.
//   {action: "vote", room, target}: a vote to remove an accepted alliance; 409 two when only two are in.
//   {action: "pick", room, x, y, on}: the viewer's alliance plans to take that city (`on`) or no longer does
//     (D187 decision 6); 400 invalid when (x, y) is not one of the 86 cities. Never blocked by the game's rules.
// A room the viewer's alliance is not in (or, for accept and decline, not invited to) is 404, as one that does
// not exist. The lib calls run in `privately`, so an error leaves as a code; no room or alliance is logged.
import { isOn } from "@/lib/flags";
import { requireWorkspace } from "@/lib/private/access";
import { featureOn } from "@/lib/private/features";
import {
  isSameOriginJson,
  NO_STORE,
  privately,
  privateError,
  requestCookies,
} from "@/lib/private/http";
import { SLUG } from "@/lib/private/sign-in";
import { warRoomInput, warRoomWrite } from "@/lib/private/war-room";
import { withContext } from "@/lib/route";

const STATUS = { not_found: 404, invalid: 400, full: 409, taken: 409, two: 409 } as const;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  if (!SLUG.test(slug)) return privateError(404, "not_found");
  if (!isSameOriginJson(request)) return privateError(403, "forbidden");
  const parsed = warRoomInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return privateError(400, "bad_request");
  const input = parsed.data;
  const jar = requestCookies(request);
  return withContext("/api/w/[slug]/war-room", slug, async (ctx, db) => {
    const now = ctx.now();
    const access = await requireWorkspace(db, slug, jar, now);
    if (!access.ok) return privateError(401, "signed_out");
    if (!(await isOn("war-room"))) return privateError(404, "not_found");
    if (!featureOn(access, "insights")) return privateError(403, "turned_off");
    const answer = await privately(`war_room.${input.action}`, () =>
      warRoomWrite(db, access, input, now),
    );
    if (!answer.ok) return privateError(STATUS[answer.code], answer.code);
    return Response.json(
      { ok: true, room: answer.room, removed: answer.removed },
      { headers: NO_STORE },
    );
  });
}
