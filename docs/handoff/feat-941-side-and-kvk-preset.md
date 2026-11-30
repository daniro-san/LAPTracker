# feat/941-side-and-kvk-preset — where we fought (#941, desk first) and the KvK kills preset at 12:00 → 16:00

## Built

**Task 1, issue #941: side and fought-on server.**

- Migration `drizzle/0099_event_side.sql` (renumbered from 0098 after #1021 took 0098) adds `events.side` (`attack`/`defence`, check constraint) and `events.fought_on_server` (1–9999, check constraint). Both are nullable and blank by default. The migration sets no values.
- `lib/repo/events.ts`: `foughtEvents(db, upTo, limit)` reads the scheduled events up to a time, newest first, with both fields. `setFought(db, id, fought)` writes them.
- `POST /api/admin/event-fought` (`app/api/admin/event-fought/route.ts`) takes `{event_id, side, server}` and needs the PIN. It accepts only scheduled events, never a manual round or a rehearsal. It refuses:
  - a side on an Origin of Chaos: 409 `no_side`;
  - an attack with no server, or with our server: 409 `attack_needs_server`;
  - a defence on another server: 409 `defence_at_home`.
- /admin has a new "Where we fought" card below "KvK opponent" (`app/_ui/admin/FoughtCard.tsx`, `FoughtForm.tsx`, copy `copy.admin.fought` in `lib/copy-admin-kvk.ts`, English only, D48). It lists the next scheduled event once its row exists and the 4 before it, Origin of Chaos included. A KvK has side chips (Attack / Defence / Not set) and a server field. An Origin of Chaos has the server field only, with the line "Origin of Chaos has no side". Choosing a side does not fill in the server.
- The form reuses the KvK opponent form's PIN press: `usePress` in `app/_ui/admin/KvkForm.tsx` now takes its URL and texts, and is exported.
- Desk: `kvkDebriefView` returns `fought` for the debrief's event. `foughtLine` (`lib/private/kvk-debrief-card.tsx`) gives "Attack on server 324" or "Defence at home" (EN, PT-BR, FR keys `debrief.fought.*`). It gives nothing while the side is blank, or for an attack with no server. The debrief page shows the line under its lead. The downloadable card is unchanged.
- Decision D174 (new), its index line, two glossary rows ("side", "fought on server"), and the ARCHITECTURE KvK row.

**Task 2: the KvK kills preset.**

- `app/_ui/kills-range-choice.ts`: `KVK_WINDOW` (10:45 → 14:00) is removed. `kvkTimes(at)` is now `{ at, to: at + KVK_EVENT_MIN }`, from `event_at_utc` and `config/kvk-map.ts`, with no new constant. `kvkTimes` lost its `cfg` argument and its `from` field, which equalled `at`.
- The chip still runs from the first to the last usable reading inside the range. An End read before 16:00 therefore ends it, at the End's time from `endReadAt`, which `rangeReads` already uses.
- The other quick ranges and any From/To pair are unchanged.
- The chip's label is the two readings' times, so no copy key named the old times. No public string changed, so translate-copy had nothing to translate.
- Recorded as a D69 amendment of 2026-11-30.

## Decisions

- D174 is new. It is not an amendment of D152, because the opponent's result keeps its own meaning.
- No decision recorded 10:45 → 14:00. Grep over `docs/decisions` finds it nowhere. It was only in `docs/handoff/feat-member-kills-by-time.md` (#917). I put the amendment on D69, which already holds Kills by time's early-End rule (`endReadAt`), and its text says the earlier window had no decision.
- Coherence checks at the route (attack needs another server; defence is at home). They validate what the owner types and infer nothing. The desk line "Defence at home" needs no server, so a defence can be saved with the server blank.

## Deviations

- The task named "on the event" for the /admin setting. /admin has no per-event editor except Rename for the current event, and the KvK opponent card leaves out Origin of Chaos. I added one small card that picks the event, rather than adding fields to either of those.
- The card offers the same 5 events as the KvK card. Older events are set by SQL only, as for 2026-11-28.

## Verified

- `pnpm vitest run app/_ui/kills-range-choice.test.ts app/api/admin/event-fought lib/private/kvk-debrief.test.ts`: 3 files, 21 tests passed.
- New or changed tests, all on invented data:
  - choice tests:
    - 12:00 → 16:00 from the 12:00 and 16:00 readings;
    - an End at 15:20 ends the chip at 15:20;
    - a missing edge slot;
    - the running-event links to 16:00;
    - an arbitrary From/To time ahead, kept unchanged.
  - route tests:
    - blank by default, then attack 324, defence, cleared;
    - Origin of Chaos server only, and its side refused;
    - contradictory sides, a manual round, a bad body and no PIN refused.
  - debrief test: blank shows nothing; attack 324 and defence, in EN, PT-BR and FR.
- Deliberate breaks, one per rule. Each was restored from a copy, and the file's hash matched afterwards:
  - the route accepts a side on an Origin of Chaos: route test 1 of 3 failed;
  - `foughtLine` shows "Defence at home" for a blank side: debrief test 1 of 11 failed;
  - the preset runs 120 minutes instead of `KVK_EVENT_MIN`: choice tests 5 of 7 failed;
  - the End is left out of the preset range (no early End): choice tests 1 of 7 failed;
  - a To time ahead is not kept (`pickTo`, the From/To filter): choice tests 1 of 7 failed.
- `pnpm vitest related --run` on the changed files ran all 518 files, because `lib/schema.ts` reaches all of them. 4 failed. My output filter cut the names, and the full `pnpm check` below later found the failures. The two that `pnpm check` named are the quota and cache invariants, fixed in 4a449a91.
- `pnpm check` through `heavy.sh`, three runs:
  1. Failed on tsc: the route test's id destructuring. Fixed in 92f2e924.
  2. Failed in 2 invariant tests that list every route and writer: `quota-gate` and `public-cache` D143. The new route is now in `NOT_QUOTA`, and `setFought` is in `NEVER_SHOWN`, because no public page reads the fields. Fixed in 4a449a91.
  3. On 4a449a91: passed. Prettier, eslint and tsc passed; 513 test files and 3448 tests passed (5 files and 27 tests skipped); no migration drift; i18n 17 languages up to date.
- Not checked: the /admin card and the desk line in a browser (no e2e or persona run, per the budget rule). The /admin card was not rendered.

## Open issues

- Public copy is not done yet. The owner said "desk first". Issue #941 points 3 and 4 remain: the event page, the alliance page, "Through the event", compare and the KvK maps, each in every language with a persona check.
- The debrief card (the picture for the leaders' channel) does not show the side. Add it only if the officers ask.
- With an End read before 16:00, the "KvK (12:00 → End)" chip and the "12:00 → End time" chip cover the same readings. With the End at its usual time after 16:00, they differ by the last reading. Both chips stay, as asked. Hiding a duplicate is a follow-up if the owner wants it.
- The admin forms each have their own PIN press (`SquadsCard`, `DiscordCommandCard`, `WorkspacesCard` and others). Only the KvK form's press is shared here. Merging the rest is a follow-up.

## Next

- After the release, the orchestrator runs one reviewed SQL update in production for the KvK of 2026-11-28 (event 354: 325 attacked 324):

  ```sql
  UPDATE events SET side = 'attack', fought_on_server = 324 WHERE id = 354 AND manual = false AND side IS NULL AND fought_on_server IS NULL;
  ```

  Expect `UPDATE 1`. 2026-11-21 and 2026-11-14 stay blank (owner).
- Follow-ups: the public surfaces of #941 (points 3 and 4), with copy in every language; optionally the side on the debrief card.

What was missing from the task prompt? Where on /admin the fields go (there was no per-event editor), and that no decision recorded the 10:45 → 14:00 window.

https://github.com/daniro-san/LAPTracker/pull/1027
