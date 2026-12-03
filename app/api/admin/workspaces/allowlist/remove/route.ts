// POST /api/admin/workspaces/allowlist/remove {workspace_id, discord_user_id, block} — /admin's Remove and
// Block on an allowlist entry (issue 1004): the entry goes and the person's sessions in that workspace end
// now; `block: true` also blocks the account there, even with a leadership role, and `block: false` on a
// blocked account lifts the block. Their notifications there stop (D148). 404 entry_not_found when the account
// is neither on the allowlist nor blocked. PIN only.
import { z } from "zod";

import { authorize } from "@/lib/auth";
import { deletePersonDevices } from "@/lib/repo/push";
import { endAllowlistEntry } from "@/lib/repo/workspaces";
import { errorResponse, withContext } from "@/lib/route";

const body = z
  .object({
    workspace_id: z.number().int().positive(),
    discord_user_id: z.string().regex(/^\d{17,20}$/),
    block: z.boolean(),
  })
  .strict();

export function POST(request: Request): Promise<Response> {
  return withContext("/api/admin/workspaces/allowlist/remove", async (ctx, db) => {
    const auth = await authorize(request.headers, db, ctx, { cron: false, pin: true });
    if (!auth.ok) return errorResponse(auth.status, auth.code);
    const parsed = body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return errorResponse(400, "bad_request");
    const { workspace_id, discord_user_id, block } = parsed.data;
    const result = await endAllowlistEntry(db, workspace_id, discord_user_id, block);
    if (result === "not_found") return errorResponse(404, "entry_not_found");
    await deletePersonDevices(db, workspace_id, discord_user_id);
    return Response.json({ ok: true });
  });
}
