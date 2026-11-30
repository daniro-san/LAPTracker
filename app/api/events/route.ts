// GET /api/events — every event with its snapshots' status (read model only, plan §12.1;
// no isTest: the public pages do not show it).
import { z } from "zod";

import { listEventsAt } from "@/lib/queries";
import { gapsCacheControl } from "@/lib/queries/window-gaps";
import { errorResponse, parseQuery, withContext } from "@/lib/route";

const noQuery = z.object({}).strict();

export function GET(request: Request): Promise<Response> {
  return withContext("/api/events", async (ctx, db) => {
    if (!parseQuery(request, noQuery)) return errorResponse(400, "bad_request");
    const now = ctx.now();
    const listed = await listEventsAt(db, now, ctx.env.SNAPSHOT_WINDOW_MIN);
    const events = listed.map(
      ({ isTest: _, afterAt: __, gapsChangeAt: ___, endRun: ____, ...e }) => e,
    );
    // Same short shared cache as /api/alliances/[unionId]/history: a visibility switch or rename
    // reaches the CDN copy within 5 minutes. No copy is kept while time alone could change the windows.
    const headers = { "Cache-Control": gapsCacheControl(listed, now) };
    return Response.json({ events }, { headers });
  });
}
