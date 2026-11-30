# feat/972-member-places: one member's last known places on the desk map

Issue #972.

## Built
- The member sheet on the desk KvK map (opened by a tap on a house, Find or a group list) now has a "Last known places" list under "Through the KvK". Each line gives the place, or "Not seen", then the source and its time, then the server:
  - alliance reading: "Alliance reading, {reading} ST · Server not known". The time is the tracker's last update for the alliance (D163 28g).
  - player history: "Player history, seen by the tracker at {time} ST · Server {sid}". The time is the row's `observed_at`. A missing `sid` shows "Server not known".
- Lines are sorted by time. A history row that appears in several player reads is shown once.
- `lib/private/kvk-mud.ts`: `memberHistory` and `onceEach`. They reuse the existing `historyRows` and `windowOf`, so this is the same SQL and the same KvK window as the mud counts. After merging #1026, that SQL also requires each history row's own `union_id` to be the own alliance; the tests' invented rows carry it. Only uid, `observed_at`, x, y and sid leave `raw_json`.
- `lib/private/kvk-map.ts`: `kvkTimeline` returns `{ steps, history }`. History is read only after the member is found in the alliance's own readings.
- `lib/private/kvk-map-words.ts`: `placeItems`. The timeline table's place column is removed (`TimelineRow` now has 3 columns), because the new list shows the same alliance places with more context.
- `app/(private)/_ui/KvkMapTimeline.tsx`: the timeline table and the list, moved out of `KvkMapControls.tsx` to stay under the 400-line lint limit.
- The POST route answers `{ rows, places }`. New copy in EN, PT-BR and FR (`insights.map.places.*`), replacing `insights.map.timeline.place`.
- D163: amendment of 2026-11-30 records this use.

## Decisions
- One list for both sources, in time order, with the source on every line, as the task asks. Keeping the old place column as well would have shown each alliance place twice.
- Alliance-reading places say "Server not known": alliance reads carry no server for a place (issue 928 comments).
- "Not seen" alone means the member was not in that reading. When the reading failed or stored no place, the reason follows: "Not seen · no usable reading", "Not seen · no place stored at this reading" (the existing `insights.map.why.*` words), so a failed reading never looks like an absence (D75; review of PR #1025).
- History rows come from the KvK window (`windowOf`: war time to war time + 240 minutes), the existing single definition. Rows observed between the Start reading and the war's start are not listed.
- No feature flag: the orchestrator's decision.

## Deviations
- The issue body asks for a castle, one place at a time on a plot, and persona reviews first. This PR builds the list only: no plot, no castle and no distance. The places reach the desk only.

## Verified
- New tests on invented data, in `lib/private/kvk-map.test.ts`: places on two servers (328, 325) and one with no server; a repeat of an old scan (the same row in a later read with another `home_sid`) shown once, at its `observed_at` and never the read time; "Not seen" for a reading with no place, and a history row with no place skipped; another alliance's member answers null, and another alliance's read of our member is never used.
- Privacy test in the route test: the timeline has the place, server and time. Console output (log, info, warn, error, debug), Discord and PostHog through the context fetch, the card and list answers, and every file in the data export ZIP have none of them.
- One deliberate break per rule, each restored with `git checkout HEAD` and its hash checked against HEAD. Each break failed a test:
  1. read time in place of `observed_at`
  2. server dropped
  3. no "Not seen", and later "Not seen" with no reason for a failed reading (2 tests failed)
  4. no dedupe
  5. another alliance's member not refused
  6. the `union_id` filter widened
  7. places logged in the route
- The first dedupe break passed, because SQL `distinct` already merges identical rows. The test now uses a repeated read with another `home_sid`, and the break fails it.
- `pnpm vitest related --run` on the changed files: 139 files, 938 tests. The one failure there (`kvk-map-shields.test.ts`, the old array shape) is fixed.
- `pnpm check` once via `heavy.sh` on the final commit.
- Screenshots at 360 px, EN, light and dark: a production build on a private local Postgres with the e2e seed, plus one invented player read. A temporary spec, not committed, opened the sheet through Find and checked there is no sideways scroll.

## Open issues
- History places exist only once the nightly player reads have run, so a live KvK shows mostly alliance readings.
- `x` and `y` in history rows are in `raw_json` only, which is purged after 90 days. Older KvKs will lose these lines.

## Next
- Follow-up: the one-place plot with the castle and the server (issue #972, design points 1–2), after A2 and the reviews that the issue asks for.
- Follow-up: once PR #1021 (`player_reads.data_at`) merges, check whether `historyRows`' `read_at` range should use it. The rows' own time stays `observed_at`.

What was missing from the task prompt? Whether the issue's flag and its castle plot were in scope, and which window bounds the history rows (I used the existing KvK window).

https://github.com/daniro-san/LAPTracker/pull/1025
