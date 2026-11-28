# feat/kvk-map-through-event — the desk KvK map shows last known places, for running and past KvKs

PR #936, issue #928, under D163 amendment 2026-11-28f (PR #938, merged into this branch). Desk only, for the workspace's own alliance. The public map is a separate PR.

## Built

- **Which KvKs**: `allianceEvents` in `lib/repo/event-readings.ts` lists the scheduled, public events the alliance is read for that have a finished reading, newest first. It never lists a manual, test or admin-only event, or another alliance's. `kvkMapView` in `lib/private/kvk-map.ts` drops every Origin of Chaos, by `isKvkDay` and by name. Event 9 ("Origin of chaos 11-07") needs the name check.
  - The picker opens running and past KvKs. A KvK with a failed, missing or unusable End stays, on its newest reading, with a note.
  - A KvK is running until its End has finished, or until a late End is no longer waited for (`SNAPSHOT_WINDOW_MIN` plus one tick, as `homeEvent`).
- **Address**: `?mapEvent=<id>&reading=<key>`. Every KvK and reading link names its KvK. An id that is not in the list, or is not an id, shows a notice and no map. A reading with no KvK in the address is not used. A reading the KvK does not have shows a note and its newest reading.
- **Places**: every member with a place at the chosen reading is on the map. Start and End places come from those rows' `raw_json` (only uid, `x` and `y`, picked in SQL). Sample places come from the arrays, matched by uid. Members without a place are listed as "no place stored at this reading" or "not read at this time". A reading or KvK with no places says so, and its kills still show.
- **Wording**: "Last known place" and "Tracker read at …". The required note is beside the plot without a tap, and in the member sheet. At 360 px the note and the plot together take 444 px. There are no paths, arrows or distances.
- **Timeline**: the page sends no timeline. Tapping a member calls `POST /api/w/[slug]/insights/kvk-map` for that member and KvK. The uid is in the body, never in an address. It needs the same origin, an officer session and Insights on, applies the map's KvK rules, and sends `no-store`.
- **Castle**: always drawn large, under the members, and it takes no taps. It uses the workspace's saved point, else (500, 500). Fit centres on it. The form, its help and error text, and its API accept 1 to 1000.
- **Distance**: the near, mid-way and far rows, the distance filter, rings and the sheet row are removed. Labels are placed in name order, never by distance. The KvK debrief's Map section is removed from its page and card, with its copy, types, calculation and tests. `eventEndPlaces` stays, because it chooses the debrief's KvK. Its `keep` option is removed, because only the map used it.
- **Shields**: `shieldScans` in `lib/repo/shield-checks.ts` takes, per member, the stored read with the newest `map_updated_at` at or before the chosen reading. It uses only reads made in the raid's window (night window start to `raidOf(day).kvk`) with a shield value and a scan time. `read_at` only bounds the window. A bubble is drawn only for `shielding` 1, with the scan time as the shield's time. From the war's start on, nothing about shields is shown except "Shields are not shown after the war starts."
- **Kills**: one median for every reading of the KvK. Kills are shown as text, colour and size, on by default once there are gains, and off at Start. A filter that matches nobody says so and can be cleared.
- **Taps**: members closer than a 45 px target are one numbered house, and a tap on it lists its members. Marks are at least one target apart, so targets never overlap. A tap goes to the house, else the label, else the mark within reach.
- **Moving the map**: Fit, +, −, Find, drag, and pinch, which is new. Find covers members with no marker, says why they have none, and says when there is no such member. Zoom, filters and the chosen member stay when the reading changes and on a live refresh.
- **Live**: `LiveRefresh` uses `nextReading`, and past that it waits one tick. All reads are of stored rows, with no upstream call and no cache.
- **Clusters**: shown at the newest reading only, with "Daily tracker read at …; centre of the members' last known places".
- The `queries.phases-not-samples` comment in `lib/queries/visibility.ts` names `eventReadings`. Desk copy is in EN, PT-BR and FR.

## Decisions

- The newest KvK opens by default, also when it has no usable End. An older one never takes its place.
- The median uses each member's newest known gain. Within one page it is the same for every reading. While a KvK runs, a new reading can change it for all of them.
- "Since the previous reading" compares with the member's latest earlier reading that has kills.
- A group is drawn at its first member's last known place, in name order.
- Fit counts other alliances' centres only as far as the grid's edge. The local check found this: the e2e seed has a centre at (824681, 824682), which had shrunk every member to one point.
- A label covers the castle only when it has no other free spot. A label with no free spot is left out. A tap, a closer zoom, Find and the readout still name the member.
- A non-blank `raw_json` place outside the grid is still drawn, so no own member with a place is dropped.

## Deviations

- The shield read is a new query on stored rows. `shieldReadings` takes the newest read by `read_at`, which 28f does not allow. It makes no upstream call.
- Earlier instructions that 28f replaced were not followed: the "shield was read" fallback, the event's own time as the war's start, and the old castle input limits.

## Verified

- On the final code, after the one merge of origin/dev that brought in #938 (the branch's third merge; D163 there is identical to 3d2e93ac): `pnpm vitest related --run` on the changed source files (232 files, 1,369 tests) and `pnpm check` (2,508 tests passed, 4 skipped) both passed. An earlier related run used another agent's file list from the shared scratch folder and is not counted.
- During the build, targeted runs found four failing tests, from three causes: a French phrase the dictionary test bans, a missing D105 fixture for the new route, and a wrong assertion in a new test. Lint and type errors were also fixed. Neither gate failed after the merge.
- Negative tests, for opening an event by id and for choosing the default: admin-only, test, manual, another alliance's, Origin of Chaos, and event 9. By id only: an event with no finished reading, and an unknown id. The timeline refuses the same ids. Positive control: a daily read that is present is never used for a place.
- Local browser check in system Chrome: a production build, a throwaway Postgres, the e2e seed, and five KvKs with 96 invented members. They were running, past with repeated places, places only at Start and End, no places, and no End.
  - Screenshots at 360, 640 and 1280 px, light and dark, plus two of the sheet: 62 `f28-*` files in the session's `scratchpad/ux-deskmap`. No horizontal scroll and no browser error. The unknown-KvK notice is among them. I looked at six of the images one by one; the others had only the automatic checks.
  - At 360 px with touch: 60 of 60 taps opened the right member or group across three zoom levels, 10 of 10 members chosen from group lists were right, and no target was under 44 px.
  - Pinch changed the map's zoom and not the page's. Stepping through readings kept the view, the member and the filter. A new stored reading appeared through the page's own refresh, with the view kept. Find's three cases and "Clear filters" worked. The page held no timeline, and the uid was never in the address.
  - The debrief page opened with no Map section.
- No upstream call was made. The no-network preload logged no refused call.

## Not tested

- A real phone, Safari or Firefox, and a screen reader.
- PT-BR and FR in a browser. Only the tests cover that copy.
- A saved castle point in a browser. Database and route tests cover it.
- The debrief card as a picture after the change. Its tests render it, but nobody looked at it.
- Production data and query times, and the Playwright e2e suite.

## Open issues

- **For `.claude/rules/private.md`** (not edited, as asked): add `lib/repo/event-readings.ts` to its `paths` list. It reads `x` and `y` and is not covered today. `lib/repo/shield-checks.ts` is not in the list either, but it reads no field in the rule's table.
- Samples stored before D163's place columns have no places, so those readings say so. Nothing can be backfilled (issue #928).
- The Filters panel closes after a reading where it is not shown. The chosen filters are kept.
- A castle point saved earlier with a 0 is drawn one square off the grid until someone saves it again.

## Next

- Privacy review and UX review (the orchestrator), then a check on a real phone and in Safari.
- Add `lib/repo/event-readings.ts` to the paths in `.claude/rules/private.md`.
- Issue #928: a test that a collected sample stores each place under its own uid, and a count-only production check after the samples of 2026-12-05.
- The public map, in its own PR, under 28d, 28e and 28f.

What was missing from the task prompt? At first, the source of the grid's size, whether the debrief should change, and the exact shield rule; 28f now has all three. Still open: which KvK opens by default when the newest has no usable End, and whether the kills median may change while a KvK runs.

PR: (added by the orchestrator)
