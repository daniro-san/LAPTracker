// GET /api/events/[id]/latest: the key of the event's newest finished reading (issue 931). An open page asks
// once a minute while the event runs and refreshes when the key changed. It comes from the shared cache,
// which every run that stores a reading invalidates (D143), so asking again reads no database; never kept
// by a browser or the CDN, so the answer is as new as that cache.
import { z } from "zod";

import { readingKey } from "@/app/_ui/event-page";
import { errorResponse, parseQuery, withContext } from "@/lib/route";

const noQuery = z.object({}).strict();
const eventId = z
  .string()
  .regex(/^\d{1,9}$/)
  .transform(Number);

export function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return withContext("/api/events/[id]/latest", async () => {
    const id = eventId.safeParse((await params).id);
    if (!id.success || !parseQuery(request, noQuery)) return errorResponse(400, "bad_request");
    const reading = await readingKey(id.data);
    if (reading === null) return errorResponse(404, "not_found");
    return Response.json({ reading }, { headers: { "Cache-Control": "no-store" } });
  });
}
