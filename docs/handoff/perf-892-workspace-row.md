# perf-892-workspace-row: the desk reads its workspace row once per request

Part of #892. Branch cut from `origin/dev` at `bc28b0db`.

## Built

- `app/(private)/_ui/desk-workspace.ts` replaces `desk-branding.ts` and `desk-default-language.ts`. One React `cache` entry per request and slug reads the workspace's branding row, including `default_language`, and its alliance's label. `deskBranding(slug, fallback)` and `deskDefaultLanguage(slug)` both come from that entry. The metadata, the layout, the frame's header, `workspaceWords` in every page, and Settings' Branding and Language cards now share it.
- `lib/repo/workspace-branding.ts`: `brandingBySlug` also selects `default_language`. `workspaceBranding` is split into `brandingRead`, which does the two queries, and `brandingOf`, which fills in the defaults. A request can then cache the read and still give each caller its own fallback title (the reader's language). `workspaceBranding` keeps its signature for the manifest, `/img/desk`, the webhook look and the save.
- `lib/private/desk-language.ts`: `deskLanguageOf(saved)` is the one check that a saved value is a desk language. `workspaceDefaultLanguage` uses it.
- Issue-471 guard (`lib/private/roster-fields.test.ts`): React `cache` is allowed in `app/(private)/_ui/desk-workspace.ts` only. `next/cache`, `unstable_cache`, `'use cache'` and `cacheTag` stay banned in every file under `app/(private)`, `lib/private` and `lib/repo`, including that one.
- Guard closed after the isolation review (should-fix items). Each of these forms of React's `cache` is now refused in the guarded folders: a named import, `React.cache` on a default or namespace import, `require("react").cache`, a destructured `require`, and an import of a module elsewhere in `app`, `lib`, `config` or `scripts` that re-exports `cache`. Comments are stripped before the scan. `desk-workspace.ts` may hold exactly one `cache(` call; a second one fails the guard. A new `describe` block has one test per pattern (`the issue 471 cache fence`). These bypasses predate this branch.
- Decisions: D141 amendment 2026-12-02 (mechanism, guard, numbers) and D168 amendment 2026-12-02 (the language is read with the branding).
- Test: `app/(private)/_ui/desk-workspace.test.ts`. One test checks one read per request for four callers. One checks isolation and staleness: workspace A's row never serves B, and the next request reads a saved change.
- The unit test stubs React `cache` with a memo per simulated request, keyed by the argument. That the real memo lasts one request rests on React's and Next's documented scope, the same as `lib/page.ts` (D141); the measurement and the live probe below check it on a production build.

## Decisions

- Option 1 of the issue: the guard is narrowed, not removed. The guard's old comment said React `cache` serves one value to every request. That is not true in a server render: React `cache` lasts one request and is keyed by its arguments (Next's docs use it to share a read between `generateMetadata` and the page). `lib/page.ts` already relies on this for the request's Pool (D141). Option 2 (read in the layout and pass it down) cannot work in the App Router, because a layout cannot pass props to its page, and the metadata and the frame would still read.
- The guard allows the one file by name, rather than React `cache` everywhere under the private folders. A new use then needs a guard change and a review.
- The cache key is the slug, and the cached value is the raw row and label. Each caller builds its own branding object from them (`brandingOf`), so no caller can change what another one sees, and two fallback languages in one request each get their own title.
- Save routes (`/api/w/[slug]/branding`, `/api/w/[slug]/desk-language`) and the manifest are route handlers. They keep their own direct reads and are not cached.

## Deviations

- None from the task. Settings' cards were moved onto the shared read too, because they read the same row (one source).

## Verified

Statements in the Postgres log (`log_statement=all`), on my own cluster, production build, e2e seed. Each document was fetched twice first, then counted on the third fetch, signed in as the LNK officer. "Row" counts the desk's read of the workspace row (branding, and the language from this branch on) plus the separate language reads. Before: `origin/dev` `bc28b0db`. After: this branch.

| Page                    | Row reads, no lang cookie | Row reads, with cookie | All statements, no cookie | All statements, with cookie |
| ----------------------- | ------------------------- | ---------------------- | ------------------------- | --------------------------- |
| `/w/lnk` (Home)         | 8 → 1                     | 4 → 1                  | 74 → 64                   | 70 → 64                     |
| `/w/lnk/members`        | 8 → 1                     | 4 → 1                  | 60 → 50                   | 56 → 50                     |
| `/w/lnk/insights`       | 8 → 1                     | 4 → 1                  | 56 → 46                   | 52 → 46                     |
| `/w/lnk/insights/debrief` | 8 → 1                   | 4 → 1                  | 79 → 69                   | 75 → 69                     |
| `/w/lnk/settings`       | 10 → 1                    | 6 → 1                  | 56 → 43                   | 52 → 43                     |

- The alliance-label reads that go with the branding row fell the same way: 6 → 3 on every page, 7 → 3 on Settings. The other 2 are other features' reads.
- Staleness and isolation on the running build. A temporary probe, not committed, fetched `/w/lnk` and `/w/msh` as each workspace's officer. It changed LNK's `brand_title` and `default_language` in the database, fetched both again, then reverted and fetched LNK again. Results: LNK `[LNK] Desk`/`en`, then `Renamed 892`/`fr`, then `[LNK] Desk`/`en`. MSH stayed `[MSH] Desk`/`en` throughout.
- Deliberate breaks, each restored and hash-checked:
  - `deskRow` without `cache` fails the one-read test (4 reads).
  - A module-level memo (a cross-request, cross-workspace cache) fails the isolation test (`expected 'Alpha desk' to be 'Beta desk'`).
  - React `cache` imported in `lib/private/desk-language.ts` fails the guard.
  - `next/cache` imported in `desk-workspace.ts` fails the guard.
  - After the review, on real files: `React.cache` on a namespace import, on a default import, `require("react").cache`, and a new `lib/` module re-exporting `cache` imported from `lib/private/desk-language.ts` each fail the guard. A second `cache(` call in `desk-workspace.ts` fails it with "2 React cache calls (one allowed)".
- No route handler, server action or client component imports `desk-workspace.ts` or the frame.
- Checks: `pnpm vitest related --run` on the changed files, `pnpm check`, and the desk and isolation e2e specs. Exit codes are in the report.

## Open issues

- Every desk document still reads the full workspace row 2 times (3 on Settings) for the access check (`requireWorkspace` and the session read), and the session table 2 times. That is outside this issue (the branding and language row). See Next.
- Measured locally on the e2e seed only, not on Vercel or Neon.

## Next

- Follow-up: the access check (`requireWorkspace`) runs more than once per desk document: the workspace row 2 times, the session 2 times, and the workspace-features join more than once (seen 3 times on Settings). A per-request share of the access result would need the same review as this change: keyed by slug and session, one request only.

What was missing from the task prompt? Nothing blocking. It helped to know that the e2e seed's officer sessions set the `lap_ws_lang` cookie, which hides the language reads. I measured with and without it.

PR: (added by the orchestrator)
