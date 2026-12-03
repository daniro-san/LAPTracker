// GET /api/w/auth/callback — Discord's one redirect URI for every workspace (D73): the slug travels in
// `state`. A bad state is refused and counted in auth_attempts; a state with no state cookie (it came back in
// another browser, issue 1063) goes to its sign-in page, which says so; anything else ends in a redirect to
// the page the officer came from (D99), the workspace, its sign-in page with a reason, or its no-access page.
// A state starting `invite.` is a sign-in through a new alliance's invite link (D130), checked against the
// invite itself, so it finishes in any browser; one starting `w.` is the sign-in chooser at /w (D131).
import { clientIp } from "@/lib/client-ip";
import { CHOOSER_STATE_PREFIX, finishChooserSignIn } from "@/lib/private/chooser";
import { privateError, redirectWith, requestCookies } from "@/lib/private/http";
import { finishInviteSignIn, INVITE_STATE_PREFIX } from "@/lib/private/invite-sign-in";
import { countSignIn, finishSignIn, STATE_COOKIE } from "@/lib/private/sign-in";
import { withContext } from "@/lib/route";

export function GET(request: Request): Promise<Response> {
  return withContext("/api/w/auth/callback", async (ctx, db) => {
    const url = new URL(request.url);
    const jar = requestCookies(request);
    const deps = { env: ctx.env, fetch: ctx.fetch, now: ctx.now() };
    const common = {
      query: url.searchParams,
      stateCookie: jar.get(STATE_COOKIE)?.value,
      ip: clientIp(request.headers),
      origin: url.origin,
    };
    const state = url.searchParams.get("state") ?? "";
    const invite = state.startsWith(INVITE_STATE_PREFIX);
    const chooser = state.startsWith(CHOOSER_STATE_PREFIX);
    const step = invite
      ? await finishInviteSignIn(db, deps, { ...common, jar })
      : chooser
        ? await finishChooserSignIn(db, deps, { ...common, cookies: jar })
        : await finishSignIn(db, deps, { ...common, cookies: jar });
    // Issue 781: the invite's sign-in has its own events (ws_invite_opened, ws_invite_completed).
    if (!invite) countSignIn(ctx, chooser ? "chooser" : "workspace", step);
    if (step.kind === "refused") return privateError(step.status, step.code);
    return redirectWith(step.location, step.cookies);
  });
}
