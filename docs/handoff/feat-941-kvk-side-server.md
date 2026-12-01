# feat/941-kvk-side-server — where each KvK was fought, on the public event pages and the desk

Issue #941. D174 and #1027 had already shipped the storage, the /admin control and the desk line. This PR adds the public event pages, and moves the words to one shared module.

## Built

- What already existed before this PR:
  - `events.side` and `events.fought_on_server` (migration 0099).
  - The /admin "Where we fought" card and `POST /api/admin/event-fought`, PIN only.
  - The debrief's line under its lead.
  - The Last KvKs strip with "Side not set" (#1105).
  - The KvK matchup with the opponent's server (`kvk_opponents`). It is a separate record and is not used here: D174 says the side is never inferred.
- `lib/fought.ts` `foughtWords(fought, words)`: the one rule that turns a side and server into words. Each caller passes its own:
  - the desk, from its dictionary: "Attack on server 324", "Defence at home", "Side not set", "Side not set, server 326";
  - the public pages, from `copy.fought`: the same, except a blank side passes `notSet: null` and says nothing, and server only reads "Server 326".
- Desk (`lib/private/kvk-debrief-card.tsx`):
  - `foughtRow` serves the Last KvKs row. That row now also names the server when the side is blank. New key `debrief.last.noSideOn` in EN, PT-BR, FR and RU.
  - `foughtLine`, the line under the lead, still shows nothing while the side is blank (D174).
- Public:
  - `listEvents` reads both columns.
  - `app/_ui/event-index.ts` `kvkFought` gives "KvK · Attack on server 324", "KvK · Defence at home", "KvK · Server 326" (server only) or just "KvK" (neither set) for a KvK, and null for an Origin of the Curse or a manual round.
  - On `/events`, a KvK row shows it in place of "KvK".
  - The event page head (`EventHead` in `app/_ui/EventView.tsx`, so both `/` and `/events/[id]`) shows it under the date.
  - New `fought` group in `lib/copy.ts`, translated into all 16 other public languages and stamped.
  - `eventKind` was pulled out of `eventIndexPage`, so the KvK test has one copy.
- `POST /api/admin/event-fought` now calls `publicCache.invalidate()` (D143). The `setFought` exemption in `lib/public-cache.test.ts` (NEVER_SHOWN) was removed.

## Decisions

- D174 amendment 2026-12-01 (public event pages). The "Public: not yet" rule ends for `/events` and the event page only.
- No feature flag. The task did not ask for one, and the text only shows what the owner set.
- Review panel, 2026-12-01: public pages never name a blank side. Visitors cannot fill it in, and it would repeat on every past KvK. The desk keeps "Side not set". The public keys `fought.notSet` and `fought.notSetOn` were replaced by `fought.server` ("Server {server}").

## Deviations

- I wrote the 16 public translations myself, from each language's glossary and the desk's existing PT/FR/RU words. I did not start 16 translator subagents for 4 short strings each. Then I ran `pnpm i18n:stamp`; `i18n:todo` is `{}`. I did not extend the glossaries.
- `/api/events` (which uses `listEvents`) now also returns `side` and `foughtOnServer`. Both are public now, so I left them in rather than adding code to strip them.

## Verified

All runs went through `orchestrator-tools/heavy.sh`. The exit codes are the real ones.

- `pnpm vitest related --run` on the 11 changed source files: exit 0. 312 files and 2277 tests passed, 23 skipped.
- The changed test files on the final code (event-index, last-kvks, public-cache, the event-fought route): exit 0, 18 tests.
- Deliberate breaks, one per rule. Each file was restored afterwards with the same hash.
  - `foughtWords` with the blank-side server branch removed: the event-index and last-kvks tests fail.
  - `kvkFought` without the KvK check: the event-index test fails.
  - The route without `publicCache.invalidate()`: `lib/public-cache.test.ts` fails.
- `pnpm check`: exit 1. Prettier, eslint and tsc passed. In vitest, 3731 tests passed and 4 timed out in unrelated files while other agents' vitest ran on the machine without the lock: `kills-check-proves`, `window-rules`, `queries/kills` and `admin/gate`. Rerun alone, those 4 files passed (66 tests). `check-drift` exit 0 and `i18n-check` exit 0, run on their own after that.
- `pnpm test:e2e e2e/public.spec.ts` (phone and wide) on a private cluster and ports: 24 passed.
- A throwaway screenshot spec, not committed, set the side through `POST /api/admin/event-fought` with the e2e PIN and captured `/events`, the event page (attack and defence) and the desk debrief at 360 and 1280 px.
  - Its assertions passed: "KvK · Attack on server 324" on `/events` and on the event page, and "Attack on server 324" on the debrief.
  - The fixture's teardown guard then flagged "unreadable answer" on RSC prefetches that the quick navigations cut off. These were aborted requests, not private fields. `public.spec.ts` wraps such navigations in `leave()`.
  - Screenshots: `wt/_shots/941/`.

- After the panel's change (blank side says nothing in public):
  - Deliberate breaks, each restored with the same hash, each failing its test:
    - a public blank side named again: event-index fails;
    - the public server-only case worded as an attack: event-index fails;
    - the desk's blank side no longer "Side not set": last-kvks fails.
  - `pnpm vitest related --run` on the changed files: exit 0, 1955 tests.
  - `pnpm check`: exit 0. 3735 tests passed, 27 skipped, no timeouts; i18n 17 public and 3 desk languages up to date.
  - The throwaway spec at phone width: 1 passed. It showed "KvK · Attack on server 324", "KvK · Server 326", and no "Side not set" on `/events`. `events-phone.png` refreshed.
  - The other screenshots in `wt/_shots/941/` were taken before this change. The event page shots and the desk shots show the attack and defence cases, which did not change.

## Open issues

- Still not shown: the alliance and player pages, "Through the event", compare, the KvK maps and Discord (#941 points 3 and 4, beyond the event pages).

## Next

- Ask the owner whether the alliance page, compare and the maps should show the side next (a follow-up on #941).

What was missing from the task prompt? That D174 explicitly said "Public: not yet" and that a test guarded it. I read the task as the later public work D174 had planned for, and recorded it as an amendment.

PR: (added by the orchestrator)
