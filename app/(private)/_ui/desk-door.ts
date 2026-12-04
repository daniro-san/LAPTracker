// The desk's door for a page's render (issue 1188): `requireWorkspace` for this request's workspace and this
// browser's session of it, run once per request. A desk document asks it more than once (the page, and the desk's
// not-found, which Next renders with every page), and each ask read the workspace row, the session, the features
// and the alliance's label again. React `cache` keeps the answer for one server render only, keyed by the slug
// and the session cookie's name and token (D141, amendment 2026-12-03): one workspace's session never serves
// another workspace, a request with no session or another one never gets a cached officer, and the next request
// asks again. The issue-471 guard allows this one call (lib/private/roster-fields.test.ts) and refuses this file
// to every route handler and Server Action: they are no render, so React `cache` would not share there, and the
// answer here is a page's (a read-only seat is served, D181). They keep calling `requireWorkspace` themselves.
import { cookies } from "next/headers";
import { cache } from "react";

import { withPageDb } from "@/lib/page";
import { pageReader, requireWorkspace } from "@/lib/private/access";
import { RENEW_MS, sessionToken } from "@/lib/private/session";

const door = cache(async (slug: string, name: string, token: string) => {
  // The one cookie the door reads, as this request carries it; nothing else from the jar reaches the answer.
  const jar = pageReader({ get: (n) => (token && n === name ? { value: token } : undefined) });
  return withPageDb((db) => requireWorkspace(db, slug, jar, new Date(), RENEW_MS));
});

/** `requireWorkspace` for a page's render of workspace `slug`, once per request and session (D99: RENEW_MS). */
export async function deskAccess(slug: string) {
  const carried = sessionToken(await cookies(), slug);
  return door(slug, carried?.name ?? "", carried?.value ?? "");
}
