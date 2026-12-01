// POST /api/admin/event-fought {event_id, side, server} — /admin's "Where we fought" card (issue 941, D174):
// whether we attacked or defended and the server the event was fought on, both nullable, as the owner sets
// them. Any scheduled event (never a manual round or a rehearsal). A side only on a KvK: an Origin of the Curse
// has the server only. An attack is on another server, so it needs one; a defence is at home. PIN only.
import { z } from "zod";

import { SERVER } from "@/config/alliances";
import { authorize } from "@/lib/auth";
import { getEventInfo, setFought } from "@/lib/repo/events";
import { errorResponse, withContext } from "@/lib/route";
import { isKvkDay, serverDay } from "@/lib/schedule";

const body = z
  .object({
    event_id: z.number().int().positive(),
    side: z.enum(["attack", "defence"]).nullable(),
    server: z.number().int().min(1).max(9999).nullable(),
  })
  .strict();

type Body = z.infer<typeof body>;

/** Why a side and server cannot go together, or null: a side only on a KvK, an attack on another server, a
 * defence at home. */
function refusal({ side, server }: Body, kvk: boolean): string | null {
  if (side !== null && !kvk) return "no_side";
  if (side === "attack" && (server === null || server === SERVER)) return "attack_needs_server";
  if (side === "defence" && server !== null && server !== SERVER) return "defence_at_home";
  return null;
}

export function POST(request: Request): Promise<Response> {
  return withContext("/api/admin/event-fought", async (ctx, db) => {
    const auth = await authorize(request.headers, db, ctx, { cron: false, pin: true });
    if (!auth.ok) return errorResponse(auth.status, auth.code);
    const parsed = body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return errorResponse(400, "bad_request");
    const { event_id: id, side, server } = parsed.data;
    const event = await getEventInfo(db, id);
    if (!event || event.manual || event.isTest) return errorResponse(404, "not_found");
    const refused = refusal(parsed.data, isKvkDay(serverDay(event.eventAtUtc, ctx.env)));
    if (refused) return errorResponse(409, refused);
    await setFought(db, id, { side, server });
    // INVARIANT cache.write-invalidates-reads (D143): /events and the event page show where a KvK was fought.
    ctx.publicCache.invalidate();
    return Response.json({ event_id: id, side, server });
  });
}
