# perf-desk-not-found: the desk's not-found reads nothing of its own

Closes #1204. Branch cut from `origin/dev` after #1205 (issue 1188) merged, rebased on `867f02f5`.

## Built

- `app/(private)/w/[slug]/not-found.tsx`: no `toReviewCount` (4 count queries) and no read status bar (about 6 queries). The frame gets `NO_WAITING` and `readStatus={false}`. Access is still `deskAccess(slug)`, which is the page's own check, shared per request since #1205.
- The same file returns the public 404 with no access check on the members' board's own pages (`/w/<slug>/board` and `/w/<slug>/board/me`, matched on the proxy's `x-pathname`). A wrong link under the board (`/w/<slug>/board/nowhere`) goes to `[...rest]` and still gets the access check and the desk frame for an officer.
- `app/(private)/_ui/Frame.tsx`: `SignedInFrame` takes `readStatus` (default shown). The bar and its Suspense boundary moved into a small `ReadStatusSlot`, which keeps `SignedInFrame` under the lint complexity limit (12).
- Tests in `app/(private)/_ui/DeskViews.test.ts`, one per behaviour: the not-found's frame has no waiting counts and no read status bar, while the same frame on a page keeps the bar; on the board's own pages the not-found asks no access, and on a wrong link under the board it still does.

## Decisions

- Why the not-found ran with every page: Next serializes each segment's `not-found` element into the RSC payload of every route under it. Its docs say so (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/not-found.md`: "Next.js sends each `not-found.js` file with every route under its segment"), and `create-component-tree.js` builds the element for every segment that has one. Home's HTML carries the not-found's title (checked in a production build).
- No file placement avoids it while keeping the desk frame for `notFound()` calls. Moving the not-found under `[...rest]` or a route group would leave the desk pages that call `notFound()` (feature off, unknown id) with the public 404 for an officer. `global-not-found.js` only serves URLs no route matches, and `[...rest]` matches every path under `/w/[slug]`. So the fix makes the not-found cheap instead of moving it.
- Board pages: `board/page.tsx` and `board/me/page.tsx` redirect an officer or a read-only seat (`requireBoard`: any tier but member) before any `notFound()`. A bad slug or a missing workspace also gave the public 404 before. So on those two paths the not-found was only ever a member's public 404, and skipping the access check changes no page anyone sees. A path the pattern does not match falls back to the access check, so a missed match costs a read and never shows more.
- No D141 amendment: the per-request cache and its fence are unchanged, and D141's amendment of 2026-12-03 still describes the not-found correctly.

## Deviations

- None.

## Verified

Statements in the Postgres log (`log_statement=all`) on my own cluster (password auth), production build, e2e seed, `lap_ws_lang=en`. Each document was fetched twice, then counted on the third fetch. Before: `origin/dev` `28f2196a` (with #1205). After: this branch at `fca3d448` (before the rebase, which only brought in #1206 and #1200).

| Page                      | Who     | All statements | Full workspace row | Session | Features |
| ------------------------- | ------- | -------------- | ------------------ | ------- | -------- |
| `/w/lnk` (Home)           | officer | 65 → 55        | 1 → 1              | 1 → 1   | 1 → 1    |
| `/w/lnk/members`          | officer | 45 → 35        | 1 → 1              | 1 → 1   | 1 → 1    |
| `/w/lnk/insights`         | officer | 48 → 38        | 1 → 1              | 1 → 1   | 1 → 1    |
| `/w/lnk/insights/debrief` | officer | 64 → 54        | 1 → 1              | 1 → 1   | 1 → 1    |
| `/w/lnk/settings`         | officer | 39 → 29        | 2 → 2              | 1 → 1   | 2 → 2    |
| `/w/lnk/board`            | member  | 19 → 14        | 2 → 1              | 2 → 1   | 2 → 1    |
| `/w/lnk/board/me`         | member  | 33 → 28        | 2 → 1              | 2 → 1   | 2 → 1    |
| `/w/lnk/board`            | officer | 29 → 14        | 2 → 1              | 2 → 1   | 2 → 1    |

- Live probe on the same builds, before and after (a temporary spec, not committed), same results except the read status bar: the LNK officer and the read-only seat get the desk's not-found on `/w/lnk/nope` and `/w/lnk/board/nope` (the seat with its read-only line). The LNK member, a signed-out visitor, the MSH officer's token under LNK's cookie name, and the LNK officer at `/w/msh/nope` get the public 404. Signed out, `/w/lnk/board` redirects to sign-in. The member's board shows no desk frame.
- Deliberate breaks, each restored and hash-checked: dropping `readStatus={false}` fails the first test; waiting counts other than `NO_WAITING` fail the first test; removing the board check fails the second test.
- Adversarial security review by a separate agent: approve, no must-fix or should-fix. Its notes: the test finds the slot by its function name (a rename breaks the test, not the app); prefetch requests skip the proxy (see Open issues).
- Checks (exit codes in the report): `pnpm vitest related --run` on the changed files, `pnpm check`, and `e2e/desk.spec.ts`, `e2e/board.spec.ts` and `e2e/isolation.spec.ts` on the phone project.

## Open issues

- Measured locally on the e2e seed only, not on Vercel or Neon.
- From the review, not checked: prefetch requests skip the proxy (`proxy.ts` matcher), so they miss its `Cache-Control: private, no-store`. Nobody has checked what Next sends for dynamic RSC prefetches of desk pages.

## Next

- Follow-up: check the `Cache-Control` of RSC prefetch responses under `/w/[slug]`, which the proxy does not touch.

What was missing from the task prompt? Nothing blocking. #1188 had no PR when this task started, so the wait was longer than "poll the PR".

PR: (added by the orchestrator)
