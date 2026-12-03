// POST /api/admin/workspaces/allowlist {workspace_id, discord_user_id, expires_on, seat?} — puts a Discord
// account on a workspace's allowlist until the end of `expires_on` (UTC), or moves that date (D71), with its
// seat: "officer" or "read_only" (D181); without one, an entry keeps its seat and a new one is "officer". A
// changed seat ends the person's sessions. PIN only.
import { z } from "zod";

import { authorize } from "@/lib/auth";
import { allowUserUntil } from "@/lib/repo/workspaces";
import { errorResponse, withContext } from "@/lib/route";

const body = z
  .object({
    workspace_id: z.number().int().positive(),
    discord_user_id: z.string().regex(/^\d{17,20}$/),
    expires_on: z.iso.date(),
    seat: z.enum(["officer", "read_only"]).optional(),
  })
  .strict();

export function POST(request: Request): Promise<Response> {
  return withContext("/api/admin/workspaces/allowlist", async (ctx, db) => {
    const auth = await authorize(request.headers, db, ctx, { cron: false, pin: true });
    if (!auth.ok) return errorResponse(auth.status, auth.code);
    const parsed = body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return errorResponse(400, "bad_request");
    const { workspace_id, discord_user_id, expires_on, seat } = parsed.data;
    const now = ctx.now();
    const result = await allowUserUntil(db, workspace_id, discord_user_id, expires_on, now, seat);
    if (result === "expiry_past") return errorResponse(400, "expiry_past");
    if (result === "not_found") return errorResponse(404, "workspace_not_found");
    return Response.json({ ok: true });
  });
}
