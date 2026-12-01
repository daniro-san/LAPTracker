// POST /api/w/[slug]/me/caravan (issue 1130, D179): a member asks for a caravan role (Coachman, VIP or
// either) or withdraws the ask, from their own page. Behind the board's door (requireBoard), the board and
// Caravans switches (D126) and an approved link (meAccess): the uid is the link's, never the request's, and
// the body is strict, so it names no uid. Same origin and JSON. 200 with the ask as now stored (null once
// withdrawn); 409 `left` when the member is no longer on the roster. Nothing is logged; an error leaves as
// its code alone (`privately`). Excluded from the officer-route walk in member-session.test.ts: tested in
// route.test.ts here.
import { meAccess, requireBoard } from "@/lib/private/access";
import { caravanAskInput, sendCaravanAsk } from "@/lib/private/caravan-asks";
import { featureOn } from "@/lib/private/features";
import {
  isSameOriginJson,
  NO_STORE,
  privateError,
  privately,
  requestCookies,
} from "@/lib/private/http";
import { SLUG } from "@/lib/private/sign-in";
import { withContext } from "@/lib/route";

type Params = { params: Promise<{ slug: string }> };

export async function POST(request: Request, { params }: Params): Promise<Response> {
  const { slug } = await params;
  if (!SLUG.test(slug)) return privateError(404, "not_found");
  if (!isSameOriginJson(request)) return privateError(403, "forbidden");
  const parsed = caravanAskInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return privateError(400, "bad_request");
  return withContext("/api/w/[slug]/me/caravan", slug, async (ctx, db) => {
    const now = ctx.now();
    const board = await requireBoard(db, slug, requestCookies(request), now);
    if (!board.ok) return privateError(401, "signed_out");
    if (!featureOn(board, "board") || !featureOn(board, "caravans"))
      return privateError(403, "turned_off");
    const me = meAccess(board);
    // INVARIANT me.link-approved: a pending, rejected or removed link sends nothing.
    if (!me) return privateError(403, "not_linked");
    const result = await privately("caravan_ask", () =>
      sendCaravanAsk(db, me, parsed.data, now, ctx.env.SERVER_TZ),
    );
    if (result === "left") return privateError(409, result);
    return Response.json({ ask: result.ask }, { headers: NO_STORE });
  });
}
