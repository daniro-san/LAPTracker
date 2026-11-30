// POST /api/w/[slug]/alliance-link {action: "make" | "off"} — Alliance settings → Alliance link (D177, issue
// 1054). Officers only: same origin, JSON, an officer's session (401 signed_out, D99). `make` answers the new
// link's path once (only its hash is kept) and stops the old link; `off` stops it. 429 rate_limited.
import { requireWorkspace } from "@/lib/private/access";
import { allianceLinkInput, changeAllianceLink } from "@/lib/private/alliance-link";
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

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  if (!SLUG.test(slug)) return privateError(404, "not_found");
  if (!isSameOriginJson(request)) return privateError(403, "forbidden");
  const parsed = allianceLinkInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return privateError(400, "bad_request");
  const input = parsed.data;
  return withContext("/api/w/[slug]/alliance-link", slug, async (ctx, db) => {
    const now = ctx.now();
    const access = await requireWorkspace(db, slug, requestCookies(request), now);
    if (!access.ok) return privateError(401, "signed_out");
    const done = await privately("allianceLink.change", () =>
      changeAllianceLink(db, access, input, now),
    );
    if (!done.ok) return privateError(429, done.code);
    const answer = Response.json(
      { path: done.path, rotatedAt: done.rotatedAt.toISOString() },
      { headers: NO_STORE },
    );
    return withActionEvent(
      ctx,
      access,
      "alliance_link",
      input.action === "make" ? "save" : "delete",
      answer,
    );
  });
}
