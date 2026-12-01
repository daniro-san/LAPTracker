# feat/941-kvk-side-server — where each KvK was fought, on the public event pages and the desk

Issue #941. D174 and #1027 had already shipped the storage, the /admin control and the desk line. This PR adds the public event pages, and moves the words to one shared module.

## Built

- What already existed before this PR:
  - `events.side` and `events.fought_on_server` (migration 0099).
  - The /admin "Where we fought" card and `POST /api/admin/event-fought`, PIN only.
  - The debrief's line under its lead.
  - The Last KvKs strip with "Side not set" (#1105).
  - The KvK matchup with the opponent's server (`kvk_opponents`). It is a separate record and is not used here: D174 says the side is never inferred.
- `lib/fought.ts` `foughtWords(fought, words)`: the one rule that turns a side and server into "Attack on server 324", "Defence at home", "Side not set", or "Side not set, server 326" when only the server is set. Each caller passes its own words:
  - the desk, from its dictionary;
  - the public pages, from `copy.fought`.
- Desk (`lib/private/kvk-debrief-card.tsx`):
  - `foughtRow` serves the Last KvKs row. That row now also names the server when the side is blank. New key `debrief.last.noSideOn` in EN, PT-BR, FR and RU.
  - `foughtLine`, the line under the lead, still shows nothing while the side is blank (D174).
- Public:
  - `listEvents` reads both columns.
  - `app/_ui/event-index.ts` `kvkFought` gives "KvK · Attack on server 324" etc. for a KvK, and null for an Origin of the Curse or a manual round.
  - On `/events`, a KvK row shows it in place of "KvK".
  - The event page head (`EventHead` in `app/_ui/EventView.tsx`, so both `/` and `/events/[id]`) shows it under the date.
  - New `fought` group in `lib/copy.ts`, translated into all 16 other public languages and stamped.
  - `eventKind` was pulled out of `eventIndexPage`, so the KvK test has one copy.
- `POST /api/admin/event-fought` now calls `publicCache.invalidate()` (D143). The `setFought` exemption in `lib/public-cache.test.ts` (NEVER_SHOWN) was removed.

## Decisions

- D174 amendment 2026-12-01 (public event pages). The "Public: not yet" rule ends for `/events` and the event page only.
- No feature flag. The task did not ask for one, and the text only shows what the owner set.

## Deviations

- I wrote the 16 public translations myself, from each language's glossary and the desk's existing PT/FR/RU words. I did not start 16 translator subagents for 4 short strings each. Then I ran `pnpm i18n:stamp`; `i18n:todo` is `{}`. I did not extend the glossaries.
- `/api/events` (which uses `listEvents`) now also returns `side` and `foughtOnServer`. Both are public now, so I left them in rather than adding code to strip them.

## Verified

(filled below)

## Open issues

- Still not shown: the alliance and player pages, "Through the event", compare, the KvK maps and Discord (#941 points 3 and 4, beyond the event pages).
- On a public event page, "KvK · Side not set" shows on every past KvK until the owner fills the blanks on /admin.

## Next

- Ask the owner whether the alliance page, compare and the maps should show the side next (a follow-up on #941).
- Ask the owner whether the public "Side not set" should be hidden (show nothing while blank) if it reads as noise.

What was missing from the task prompt? That D174 explicitly said "Public: not yet" and that a test guarded it. I read the task as the later public work D174 had planned for, and recorded it as an amendment.

PR: (added by the orchestrator)
