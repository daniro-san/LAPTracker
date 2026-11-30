// POST /api/w/[slug]/calendar — the Calendar tab's writes (issue 300): add an entry, change fields of one
// (each with the version the officer saw), or delete it (a whole entry softly, with a short Undo, D123). A write: same origin and a JSON body (D71). A
// field changed by someone else since answers 409 with its newer value in the officer's words (issue 293).
// The lib calls run in `privately`, so an error reaches app_errors as its code alone, never with what an
// officer typed.
import { z } from "zod";

import { requireWorkspace, type WorkspaceAccess } from "@/lib/private/access";
import { createEntry, editEntry } from "@/lib/private/calendar";
import { removeEntry } from "@/lib/private/calendar-delete";
import {
  editCounted,
  fieldChange,
  isPick,
  newEntry,
  type Field,
} from "@/lib/private/calendar-model";
import { conflictSaid, conflictYours } from "@/lib/private/calendar-words";
import { WORKSPACE_LANG_COOKIE } from "@/lib/private/cookies";
import { withActionEvent } from "@/lib/private/desk-action";
import { pickWorkspaceLanguage, WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import { featureOn } from "@/lib/private/features";
import {
  isSameOriginJson,
  NO_STORE,
  privately,
  privateError,
  requestCookies,
} from "@/lib/private/http";
import { SLUG } from "@/lib/private/sign-in";
import { withContext } from "@/lib/route";

const id = z.number().int().positive();
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), entry: newEntry, requestId: z.uuid() }).strict(),
  z
    .object({
      action: z.literal("edit"),
      entry: id,
      week: z.string().nullable(),
      changes: z.array(fieldChange).min(1).max(10),
    })
    .strict(),
  z
    .object({
      action: z.literal("delete"),
      entry: id,
      scope: z.enum(["all", "one", "after"]),
      week: z.string(),
      requestId: z.uuid(),
      undo: z.literal(true).optional(),
    })
    .strict(),
]);

const ok = (extra: object = {}) => Response.json({ ok: true, ...extra }, { headers: NO_STORE });
const STATUS = { not_found: 404, invalid: 400, not_in_alliance: 400, same_person: 400 } as const;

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
  const jar = requestCookies(request);
  return withContext("/api/w/[slug]/calendar", slug, async (ctx, db) => {
    const now = ctx.now();
    const access = await requireWorkspace(db, slug, jar, now);
    if (!access.ok) return privateError(401, "signed_out");
    if (caravansOff(input, access)) return privateError(403, "turned_off");
    if (input.action === "create") {
      const made = await privately("calendar.create", () =>
        createEntry(db, access, input.entry, input.requestId),
      );
      if (made.ok) return withActionEvent(ctx, access, "calendar", "add", ok({ id: made.id }));
      return privateError(made.code === "invalid" ? 400 : 409, made.code);
    }
    if (input.action === "delete") {
      const done = await privately("calendar.remove", () => removeEntry(db, access, input, now));
      if (done === "not_found") return privateError(404, done);
      // The whole entry went (D123): the page offers Undo, counted as undo_delete (D115).
      const answer = done === "deleted" ? ok({ deleted: true }) : ok();
      return withActionEvent(
        ctx,
        access,
        "calendar",
        input.undo ? "undo_delete" : "delete",
        answer,
      );
    }
    const result = await privately("calendar.edit", () => editEntry(db, access, input, now));
    if (result.ok) return editDone(ctx, access, input.changes);
    if (result.code !== "stale") return privateError(STATUS[result.code], result.code);
    return stale(result.conflicts, request, now);
  });
}

/** An edit that went through, counted (issue 1064): a caravan's picks are `caravan` / `save`. */
function editDone(
  ctx: Parameters<typeof withActionEvent>[0],
  access: WorkspaceAccess,
  changes: { field: Field }[],
): Response {
  const counted = editCounted(changes.map((c) => c.field));
  if (counted.feature === "calendar") return withActionEvent(ctx, access, "calendar", "edit", ok());
  return withActionEvent(ctx, access, "caravan", "save", ok(), { standby: counted.standby });
}

/** D126: while Caravans is off, no caravan is added and no seat or standby is picked. */
function caravansOff(input: z.infer<typeof body>, access: WorkspaceAccess): boolean {
  const caravan =
    input.action === "create"
      ? input.entry.kind === "caravan"
      : input.action === "edit" && input.changes.some((c) => isPick(c.field));
  return caravan && !featureOn(access, "caravans");
}

type Conflicts = Extract<Awaited<ReturnType<typeof editEntry>>, { code: "stale" }>["conflicts"];

/** 409: each field someone else changed, in the officer's words. */
function stale(conflicts: Conflicts, request: Request, now: Date): Response {
  const language = pickWorkspaceLanguage(
    requestCookies(request).get(WORKSPACE_LANG_COOKIE)?.value,
    request.headers.get("accept-language"),
  );
  const t = WORKSPACE_DICTIONARIES[language];
  const said = conflicts.map((c) => ({
    field: c.field,
    version: c.version,
    said: conflictSaid(c, t, language, now),
    yours: conflictYours(c, t, language),
  }));
  return Response.json({ code: "stale", conflicts: said }, { status: 409, headers: NO_STORE });
}
