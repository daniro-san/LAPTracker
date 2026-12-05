// POST /api/w/[slug]/desk-access {user, requestId, undo?} — the R5's Remove on Alliance settings' "Who can
// open the desk" (issue 621, D181 amendment 2026-12-05): /admin's Remove of a person's running allowlist
// entry, which ends their sessions and notifications here, or the R5's own Undo of it for a short while
// (D123; the question's request id makes a repeat change nothing). Same origin and JSON only, a session of
// this workspace (a read-only seat is refused at the door, D181), and the R5's own (403 not_r5); never the
// R5's own entry (400 self). Nothing is logged.
import { z } from "zod";

import { requireWorkspace } from "@/lib/private/access";
import { changeDeskEntry, isR5 } from "@/lib/private/desk-access";
import { withActionEvent } from "@/lib/private/desk-action";
import {
  isSameOriginJson,
  NO_STORE,
  privateError,
  privately,
  requestCookies,
} from "@/lib/private/http";
import { SLUG } from "@/lib/private/sign-in";
import { withContext } from "@/lib/route";

const body = z
  .object({
    user: z.number().int().positive().max(2_147_483_647),
    requestId: z.uuid(),
    undo: z.literal(true).optional(),
  })
  .strict();

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  if (!SLUG.test(slug)) return privateError(404, "not_found");
  if (!isSameOriginJson(request)) return privateError(403, "forbidden");
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return privateError(400, "bad_request");
  const input = parsed.data;
  return withContext("/api/w/[slug]/desk-access", slug, async (ctx, db) => {
    const access = await requireWorkspace(db, slug, requestCookies(request), ctx.now());
    if (!access.ok) return privateError(401, "signed_out");
    // INVARIANT desk-access.r5-only: only the R5 removes access here, whatever the page showed (issue 621).
    if (!(await isR5(db, access))) return privateError(403, "not_r5");
    if (input.user === access.user.id) return privateError(400, "self");
    const done = await privately("desk-access", () =>
      changeDeskEntry(db, access, input, ctx.now()),
    );
    if (!done) return privateError(404, "not_found");
    const ok = Response.json({ ok: true }, { headers: NO_STORE });
    return withActionEvent(ctx, access, "desk_access", input.undo ? "undo_delete" : "delete", ok);
  });
}
