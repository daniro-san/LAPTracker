# feat/player-event-timeline: "Through the event" on the public player page

Officers' request of 2026-11-28 (Discord): a member gained +42.6K kills "during the KvK" while offline, and only a database query could show when.

## Built
- `lib/queries/player-event.ts`:
  - `playerEventReadings(db, eventId, uid)`: the player's might and kills at the event's Start, at each sample slot and at its End, oldest first.
    - Start and End come from `member_snapshots` by uid, the way `memberMovers` and `playerProgress` read them.
    - Each sample gives one element per array: `member_power[i]` and `member_kills[i]`, with `i = array_position(member_uids, uid)`. The read covers only the alliance rows of the alliances the player was in at the Start or End, and only that one event.
    - A sample with no usable alliance row, or with the uid missing from `member_uids`, comes back as `read: false`, which shows as "no reading".
    - Also left out: samples still running, the Befores and Afters between windows (D160), failed alliance rows, and events that are not public (`publicEvent`). It returns null when the player is in neither the Start nor the End.
  - `throughEvent(readings)`: the page's lines.
    - Each reading gets its change since the previous fresh reading. A stale reading shows its values with the Stale mark and no change (glossary "stale").
    - A run of samples with no change in either figure folds into one line ("10:15–14:00 · no change"), and so does a run not read ("no reading").
    - The Start and End always keep their own lines.
- `app/_ui/PlayerThroughEvent.tsx`: a section with `id="through"` under "Across events".
  - It shows the newest sampled event the player was read in. A plain GET picker (`?through=<eventId>`, keeps `range` and `before`, works without JS, 44 px controls) shows the older ones.
  - Each line shows the time in the viewer's clock, then Might and Kills side by side, each with its change. The column head is "Time (ST)" on the server's clock and "Your time" on the viewer's own clock.
  - The card is capped at `sm:max-w-xl`, so Might and Kills stay close together from 640 px.
  - Only lines where might fell get a light `bg-yarn/5` tint. A might drop next to a kills rise is shown as its two numbers, with no label (D75).
  - A one-line takeaway above the list names the reading with the biggest kills rise and its might change over the same span ("Biggest change: kills +38.8K and might −5.2M between 13:15 and 13:30."). It is hidden when kills never rose.
  - A stale reading's values are dimmed beside its ○ Stale mark. When any reading is stale, a line under the note says "Stale: the game's data was more than 20 minutes old."
  - The neutral note under the list: "Kills count every fight in that time, attacking or defending, including after the event's own end."
- `app/_ui/PlayerAcrossEvents.tsx`: each card whose event is in the picker gets a "Minute by minute ›" link to `?through=<id>#through`. The link has its own 44 px target, above the card's stretched link.
- `app/_ui/public-reads.ts` `sharedPlayerEvent(uid, eventId)`: the public read cache (D143), keyed by player and event.
- The page (`app/(pages)/players/[uid]/page.tsx`): `throughOf` builds the options from `history.rows` ∩ `sharedEvents().sampled`, newest first. Events with only a Start and an End are not listed, because "Across events" already shows them.
- `lib/copy.ts`: `history.through*` (EN), translated into the 17 languages with the translate-copy flow and stamped; glossary rows added for de and tr.
- `lib/queries/visibility.ts`: the `queries.phases-not-samples` comment names `playerEventReadings` among the sample readers.
- `lib/queries/player-event.test.ts`, one test per stated behaviour:
  - the series values;
  - the changes, including a stale reading;
  - folding unchanged and unread runs;
  - a missing slot: no alliance row, or the member absent;
  - no private field returned (exact keys, `findBlockedKeys`, and no `memberX`/`memberY`/`memberNames`/`rawJson` in the module);
  - null for a player who was not in the event;
  - null for an admin-only event and for a test event (coordinator's guard tests);
  - a failed alliance row shows as not read, and a sample still running is left out.

## Decisions
- Placement: a section of its own, with a picker. Why:
  - The page loads one event's readings per view, which is one bounded query cached per (uid, event).
  - A disclosure on every "Across events" row would load every event's samples up front, or need a new client route.
  - The URL can be shared, and an officer can send it.
- Changes are measured against the previous fresh reading. After a stale or unread reading, the next change still adds up to the full movement.
- The kills-rise-with-might-drop rows are not labelled. Only the might-fell tint and the takeaway point at them, and both state numbers only.
- UX review of PR 926 (coordinator): option 1 used the card cap, not fixed columns. The other points are applied as listed. "Time (ST)" applies to the server's clock only; a viewer on their own clock keeps "Your time".
- No chart. The lines already are the readout (time and both numbers). A D68/D158 chart would repeat them, and the task listed it as optional.
- Times are those `eventSamples` uses: the Start at `before_at`, the End at `after_at`, samples at `slot_at`.

## Deviations
- The note is not the prompt's "Kills include defence: a city that is hit gains kills too." The coordinator replaced it twice during the build. The final text follows the owner's reading of battle reports: defending produces kills when the defending troops kill attackers.
- `lib/copy-war.ts` (`carriedHelp`) still says "Defenders and support players gain no kills", which contradicts the new note. It is left as it is: a separate PR fixes it.
- The prompt says Start and End "keep the roster in raw_json; see how memberMovers reads it". `memberMovers` reads `member_snapshots` (uid, power, kills), not `raw_json`, so this build does the same. `raw_json` is never read.

## Verified
- `lib/queries/player-event.test.ts`: 9 tests pass. `pnpm vitest related --run` on the five changed source and test files: 32 files, 184 tests pass.
- `pnpm vitest related --run` on the changed files touched 212 files, since `lib/copy.ts` is imported everywhere. The 17 failures were all 10 s timeouts in workspace tests, under load from a parallel `tsc`. The same files pass when run on their own.
- `pnpm check` after the UX changes passes: vitest 2452 passed, 4 skipped; i18n 17 languages up to date.
- Not checked in a browser: there was no local dev server with seeded samples in this session.

## Open issues
- When a player moved alliance during an event, samples are read in the Start's and the End's alliances only. A third alliance in between shows as "not read".

## Next
- Re-take the UX review's screenshots after these changes (360/640/1280, light and dark).
- Translators kept the English "ST" in sv, nl and zh-CN, and used local abbreviations elsewhere (HS, SZ, CS, SS, WS, GMC). A native speaker can confirm these read as server time.
- Patch notes entry in `lib/patch-notes.ts` at the next release-prepare.

What was missing from the task prompt? Where Start and End member values live: `member_snapshots`, not `raw_json`.

PR: (added by the orchestrator)
