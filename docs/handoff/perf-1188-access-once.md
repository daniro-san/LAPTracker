# perf-1188-access-once: a desk page checks access once per request

Closes #1188. Branch cut from `origin/dev` at `dcf4caee`.

## Built

- `app/(private)/_ui/desk-door.ts`: `deskAccess(slug)` is the access check for a page's render. It reads the session cookie with `sessionToken`, then calls `requireWorkspace(db, slug, pageReader(...), now, RENEW_MS)` through React `cache`, keyed by the slug, the cookie's name and its token. The reader it passes serves only that one cookie.
- Every desk page that called `requireWorkspace(db, slug, pageReader(await cookies()), now, RENEW_MS)` now calls `deskAccess(slug)`: Home, Members, Settings, What's new, Thefts, Start here, Import, Shots, the desk's not-found, and the three page helpers (`roll-call-page.ts`, which serves Insights and the debrief; `notice-pages.ts`; `calendar-page.ts`). The board pages (`requireBoard`) and every route handler are unchanged.
- Issue-471 guard (`lib/private/roster-fields.test.ts`): React `cache` is allowed in exactly two files, `desk-workspace.ts` and `desk-door.ts`, with one `cache(` call each. A new test refuses `desk-door.ts` to every route handler and metadata route (`route`, `icon`, `opengraph-image` and the rest, as `.ts`, `.tsx` or `.mjs`) and every `"use server"` file, whether they import it directly or through other modules. It also checks that its import walk finds the door from `roll-call-page.ts` (direct) and from Insights' page (through another module).
- Decisions: D141 amendment 2026-12-03 (states exactly what the guard allows, with the numbers) and D181 amendment 2026-12-03 (pages reach the seat rule through `deskAccess`).
- Test: `app/(private)/_ui/desk-door.test.ts`, on PGlite with the real `requireWorkspace` and real sessions. It has three tests: one check per request for the page and the not-found, and a new check on the next request; isolation across slug and session; and the read-only seat.

## Decisions

- Why twice: `app/(private)/w/[slug]/not-found.tsx` runs `requireWorkspace` and is rendered with every page under `/w/[slug]`. Home's RSC payload carries the not-found's rendered title element (checked in the HTML of a production build). The page and the not-found are the two callers.
- Cached at the page's call (`requireWorkspace` with `pageReader` and `RENEW_MS`), not inside `lib/private/access.ts`. Route handlers call the uncached door with `requestCookies(request)`, so each write re-checks the session and the seat stays refused. React `cache` does nothing in route handlers and Server Actions (Next's authentication guide), and the guard keeps them from importing the file in any case.
- The key includes the cookie's name and token, not only the slug. Within one request the cookie is fixed, so the slug alone would be enough while React's scope holds. The token in the key means a wider scope still could not hand one session's answer to another.
- `now` is taken once, by the first caller in the request. The callers' own `now` values differed by milliseconds.
- One new file instead of a second `cache(` call in `desk-workspace.ts`. That file holds the public branding row; the session belongs elsewhere.

## Deviations

- None.

## Verified

Statements in the Postgres log (`log_statement=all`), on my own cluster (password auth), with a production build and the e2e seed. Signed in as the LNK officer. Each document was fetched twice first, then counted on the third fetch. Before: `origin/dev` `dcf4caee`. After: this branch. The counts are the same with and without the `lap_ws_lang` cookie.

| Page                      | All statements | Full workspace row | Session | Features join | Paused allowances |
| ------------------------- | -------------- | ------------------ | ------- | ------------- | ----------------- |
| `/w/lnk` (Home)           | 70 → 65        | 2 → 1              | 2 → 1   | 2 → 1         | 2 → 1             |
| `/w/lnk/members`          | 50 → 45        | 2 → 1              | 2 → 1   | 2 → 1         | 2 → 1             |
| `/w/lnk/insights`         | 53 → 48        | 2 → 1              | 2 → 1   | 2 → 1         | 2 → 1             |
| `/w/lnk/insights/debrief` | 69 → 64        | 2 → 1              | 2 → 1   | 2 → 1         | 2 → 1             |
| `/w/lnk/settings`         | 44 → 39        | 3 → 2              | 2 → 1   | 3 → 2         | 2 → 1             |

- The fifth statement saved on each page is one of the alliance-label reads. Settings' remaining extra row and features read come from its own cards, not from the access check.
- Live probe on the running build (a temporary spec, not committed), `/w/lnk/<unknown path>`: the LNK officer gets the desk's not-found; the read-only seat gets it with the read-only line; signed out, and the MSH officer's token under LNK's cookie name, get the public 404. `/w/lnk` with the MSH officer's token under LNK's cookie, and `/w/msh` with the LNK officer's cookie, show the sign-in. LNK's member is redirected to the board. The seat's Home shows the read-only line. The officer's Home has no read-only line.
- Deliberate breaks, each restored and hash-checked:
  - `door` without `cache` fails the once-per-request test (`toBe` on a second object).
  - Keying by the slug only (the token read inside) fails the isolation test (`signed_out` served where `other_workspace` was due).
  - The door's reader without `pageReader` fails the seat test.
  - `share/route.ts` importing `desk-door.ts` fails the new guard. So does the route importing `roll-call-page.ts`, which reaches the door through another module, and a `"use server"` file importing it.
  - A second `cache(` call in `desk-door.ts` fails the guard with "2 React cache calls (one allowed)".
  - After the review: a new `route.tsx` importing the door fails the guard, and an import walk that never matches fails the guard's own check that it finds the door.
- Checks (exit codes are in the report): `pnpm vitest related --run` on the changed files, `pnpm check`, and `e2e/desk.spec.ts` plus `e2e/isolation.spec.ts` on the phone project. That run includes the read-only seat e2e (D181).

## Review

An adversarial security reviewer (a separate agent) checked isolation, session confusion and the seat. Verdict: approve. It raised two should-fix items, both in the guard, and both are fixed. First, the guard matched only `route.ts`; it now also matches `route.tsx`/`.mjs` and the metadata routes. Second, nothing proved the import walk could find anything; the guard now asserts that it finds the door from two real files. Notes left as they are:
- The seat test shows the door refuses a write, not that a write cannot get the page's answer; the guard covers that.
- The import walk does not resolve `.js`-suffixed specifiers, template-literal dynamic imports or aliases other than `@/`. None are used to reach the door today.
- The first caller's `now` is used for the whole request.

## Open issues

- The desk's not-found is still rendered with every desk page, and apart from the access check it still reads: `toReviewCount` (4 count queries) and its frame's read status (about 8 queries). On Members after this change, 12 statements still run twice. See Next.
- Measured locally on the e2e seed only, not on Vercel or Neon.

## Next

- Follow-up: the desk's not-found (`app/(private)/w/[slug]/not-found.tsx`) is rendered with every page under `/w/[slug]`, so each desk document also pays for its waiting counts and its frame's read status, about 12 statements. Options to weigh: render the not-found's frame without those reads, or share `toReviewCount` and the read status per request behind the same guard and review.
- Follow-up: the members' board pages run `requireBoard`, and the desk's not-found then runs `requireWorkspace` for the same session (refused as `member`). From reading the code (not measured), that is two access checks per board document. Sharing them needs `requireBoard` in the same per-request door, with its own key and review.

What was missing from the task prompt? Nothing blocking. It would have helped to know that the second access check came from the desk's not-found, which Next renders with every page, rather than from the page itself.

PR: (added by the orchestrator)
