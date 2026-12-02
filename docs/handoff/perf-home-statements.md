# perf-home-statements — a warm load of `/` runs no SQL

Closes #1141. Branch cut from `origin/dev` at `1e8566e2` (after #939 merged as #1142).

## Built

- **Where the 115 statements came from.** On the e2e seed, the document of `/` ran 1 statement. The other 114 came from Next 16's prefetch of the links on the page. For each link to a dynamic route, Next sends two requests: the route's tree (`next-router-segment-prefetch: /_tree`, 0 statements) and its metadata only (`next-router-state-tree` `metadata-only`). The metadata request runs the route's `generateMetadata`. Four links to the event's alliance pages (`/events/2/alliances/<id>`, plus `?show=joined` and `?show=left`) cost 23 statements each, and the Event vs event link cost 22, because those pages read the database directly. The 1 statement on the document was `loadLaterStarts`.
- **The event's alliance page** (`app/_ui/alliance-page.ts`): its reads are a shared entry `event-alliance` (D143), keyed by event, alliance, D173's pause, and whether the page shows the figures so far. The entry holds the detail, history, names, ledger ranks, statement, roster change and member movers. The detail's role and gap Maps are stored as their entries and rebuilt for each request. The order stays "event list, then key, then figures". The key now comes from the existing shared `reading-key` entry, which the page's poll also answers from. The latest sample behind "so far" is a second entry, `alliance-so-far`, keyed by the standing's time.
- **Event vs event** (`lib/queries/compare.ts`, `compare-player.ts`, the page): `comparePicks` takes the shared event list instead of reading `listEvents` again. The comparison is a shared entry (`compare`, `compare-player`) keyed by the resolved events A and B, the alliance or player, and the pause. The home event is still worked out from `now` for each request.
- **Standing over time** (`app/_ui/Standing.tsx`): one shared entry `standing`, keyed by the UTC day, for every alliance page. Before this, every view read 90 days of daily rosters.
- **`loadLaterStarts`** (`app/_ui/kills-context.ts`): shared entry `later-starts` by event.
- **`detailsState`** (`lib/queries/alliance-list.ts`): `lookupOf` read the alliance's lookup, then `lookupsOn` read the whole day's lookups. The primary key is (union_id, day), so the day's list already holds the alliance's row. It now reads the day's lookups once: 4 statements instead of 5.
- D143: a dated amendment with the new entries and the numbers.
- Tests: `app/_ui/event-page.test.ts` checks that a second view of the event's alliance page (its rows, Standing over time and the later Starts) reads no rows, and that the first view after a sample shows it. `lib/queries/compare.test.ts` checks that a second view of Event vs event reads no rows.

## Decisions

- Prefetching stays on. The prefetches do no harm once their metadata is cached. Turning them off would slow navigation.
- On the event's alliance page, the key comes from the `reading-key` entry, not from inside the figures' entry. The page needs `live` (the progress, read after the key) to pick its movers. The poll answers from the same entry, so the page's key and the poll's key cannot disagree.
- Standing is keyed by the UTC day because `dailyAlliances` takes its 90-day start from `now` in UTC. "No standing" is kept as `{ standing: null }`. The key has no ids, so this adds no crawl entries.
- No new invalidation. Every table the new entries read (snapshot tables, `daily_rosters`, `tracked_sets`, `events`, `player_frames`) is already in D143's list, and the source guard `lib/public-cache.test.ts` passes.
- #892 is not part of `/`'s count. That duplicate is the desk's workspace row, which only private pages read. I left it alone, so the issue-471 guard (no React `cache` under `app/(private)`, `lib/private`, `lib/repo`) is unchanged.

## Deviations

- Beyond `/`, I also fixed `detailsState` and Standing over time. Both are duplicate or uncached reads on the alliance pages the task asked me to measure.

## Verified

Statements in the Postgres log (`log_statement=all`), local production build, e2e seed, warm cache. Each page was loaded twice first. "doc" is the document alone (an HTTP GET). "browser" is a full `page.goto` until network idle, so it includes prefetches and polls. Before: `origin/dev` at `1e8566e2`. After: this branch at `9b6725c3`.

| Page | before doc | before browser | after doc | after browser |
| --- | --- | --- | --- | --- |
| `/` | 1 | 115 | 0 | 0 |
| `/events/[id]` (home event) | 1 | 115 | 0 | 0 |
| `/events/[id]/alliances/[unionId]` | 27 | 37 | 0 | 8 |
| `/alliances/[unionId]` | 5 | 43 | 4 | 16 |
| `/players/[uid]` | 0 | 26 | 0 | 4 |
| `/events/compare?b=` | 26 | 48 | 2 | 2 |
| `/events/compare?b=&alliance=` | 24 | 69 | 0 | 0 |
| `/events/compare?b=&player=` | 21 | 21 | 0 | 0 |

- Every request the browser sent after `/`'s document, replayed alone with its own headers: before, 10 tree requests at 0 statements and 10 metadata requests, 5 at 0 and 5 at 22–23. After, all at 0.
- What is left, and why it stays:
  - `detailsState` (4 statements) on `/alliances/[id]` and in each metadata prefetch of a link to it. D143 reads it per view: it depends on the clock, the day's lookup claims and the workspaces' sealed keys. The link card names today's lookup (#1010). That is the 16 on `/alliances/[id]` (its document, plus three range links), 8 on the event's alliance page (two links) and 4 on the player page (one link).
  - Event vs event's 2: `eventPulses` reads the sampled events and the expected alliances for the compare pulse. Small; listed under Next.
- Largest shared entry on the seed: about 10 KB.
- The new tests, with one deliberate break each, restored afterwards and hash-checked: a random key part on `event-alliance` → the alliance-page test fails ("select" called 12 times); `getComparePage` reading past `shared` → the compare test fails (9 times). The `detailsState` merge is covered by existing tests: an alliance id that never matches makes 2 tests in `lib/lookup.test.ts` fail.
- Checks (exit codes in the report): `pnpm vitest run` on the affected tests, `pnpm check`, `e2e/public.spec.ts`.
- Adversarial review (correctness): see the report.

## Open issues

- `pnpm vitest related --run <files>` finds no test files for these paths in this worktree. I ran the affected test files by name instead.
- In every e2e run, before and after, the server logs a `DataUnavailableError` at start: Next revalidates an event-cache entry left from the last run while the database is being re-seeded. The harness causes it; this change has nothing to do with it.
- Not measured on Vercel or Neon. The counts are local, on the e2e seed.

## Next

- Event vs event: `eventPulses` could take `sampled` from the shared event list and read the expected alliances through a shared entry (2 statements a view).
- `/alliances/[id]`'s metadata prefetch runs `detailsState` for each range link (`?range=7d|30d|90d`). Its metadata only needs today's lookup time, which is one statement. Worth a look if the alliance pages' cost matters.
- The fight clock page (`getFightClock`) reads `listEvents` itself. I did not measure it.

What was missing from the task prompt? Nothing blocking. It helped to know that the 115 statements come from the metadata prefetches, not from the page's own render.

PR: (added by the orchestrator)
