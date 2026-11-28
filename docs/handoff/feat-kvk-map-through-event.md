# feat/kvk-map-through-event — the desk KvK map shows last known places, for running and past KvKs

PR #936, issue #928, under D163 amendments 2026-11-28f (PR #938, merged into this branch) and 2026-11-28g (read on `origin/docs/map-data-time` at 1221ec03, not merged yet; it replaces 28f's Time rule). Desk only, for the workspace's own alliance. The public map is a separate PR. Another agent is designing a new drawing; see "The drawing".

## Built

- **Which KvKs**: `allianceEvents` in `lib/repo/event-readings.ts` lists the scheduled, public events the alliance is read for that have a finished reading. It never lists a manual, test or admin-only event, or another alliance's. `lib/private/kvk-map.ts` drops every Origin of Chaos, by `isKvkDay` and by name (event 9 needs the name check). Running and past KvKs can be opened, also one with no usable End, with a note.
- **Address**: `?mapEvent=<id>&reading=<key>`. Every KvK and reading link names its KvK. One that cannot be opened shows a notice and no map. A reading with no KvK in the address is not used.
- **Times** (review M1): a reading has two times.
  - `dueAt` is a sample's slot, or the event's `before_at` or `after_at`. It gives the key, the order and the next check, so a late or resumed run moves none of them.
  - `readAt` is this alliance's own `source_updated_at`. Every time shown uses it: the picker, the line over the map, "Kills so far", the kills baseline, the sheet, the timeline and the shield scan cutoff. With no usable row, or no time sent, the picker and the timeline show a planned time ("Due 13:15"). The line over the map says the same, and never that the alliance was read.
- **Shields**: shown only when the whole call was surely before the war (`shieldNoteOf`). The tracker's time must be before it, and so must the latest time our call can have been made: the end of the run or 20 minutes after the tracker's time, whichever is first. If that is not sure, no shield shows, and a line says the reading may be from after the war started. A sample due at or after the war's start is always after it. The scan is the stored read with the newest `map_updated_at` at or before `readAt`, in the raid's window.
- **Places**: every member with a stored place at the chosen reading is on the map. The others are listed as "no place stored at this reading" or "not read at this time".
- **Note and wording**: "Last known place", "Tracker data from …" (28g) and the 28f note beside the map, once. No text says that the tracker was read at the time of its data. There are no paths, arrows or distances.
- **Group list** (review M2): it shows only at its own reading, and only while one mark still holds all its members (`groupOf`). Otherwise it closes, and does not open again by itself.
- **Labels**: a label is drawn only when its whole mark is inside the plot and every line of the label is nearer its own mark than any other house, group or alliance centre, also one that is cut off. The text is held to the side that faces its mark. If there is no such spot, the label is hidden. The other alliances' labels follow the same rule.
- **Nobody selected**: the map opens with no ring and "Tap a house or use Find". Both steps start with the first member by name. The selected mark has two plum rings. "No kills gained" is said once. In `Readout`, items with an id never use the address fragment, and an item that is gone selects nobody.
- **Phone layout**: the note, one row of controls (Fit, +, −, Find, Names) and the plot come right under the choices. Filters and the other lines are under the map, and the castle form is closed. Filters and the castle form use a plain `<details>`: `Disclosure` is a menu that closes on a tap outside it, so a tap on the map would close Filters.
- **Live checks**: the open map asks `GET /api/w/[slug]/insights/kvk-map?part=list`, the list of readings with no member. It asks for `part=card` only when the list changed and the newest reading is followed. With another reading open, only the list is replaced. Insights is not reloaded, and nothing is cached. Checks stop when the KvK is no longer running.
- **Timeline**: `POST` on the same route. `memberReadings` picks that one member in SQL, in one statement. The limit is 600 per workspace per 15 minutes, with the existing `recordFailure`. The limit costs two statements per request, and it fits, so it is used.
- **Debrief**: `newestEndedEvent` gives only the event's time, by the same rules (`newestStartEnd`). `eventEndPlaces` is removed, and so is the debrief's Map section, on its page and card.
- **What's new** (review M3): the owner's three map lines and the officers' note, in three languages, now say last known places and nothing about distance. No other entry changed.
- **Also fixed, not in the review**:
  - A sample's unknown kills or might were read as 0, so the next known value looked like a gain. They now stay unknown (D15).
  - A group's count could wrap onto two lines at the plot's edge, so "12" could read as "1".
  - Two timeline rows with the same time had the same React key.

## The drawing

- `app/(private)/_ui/KvkMapArt.tsx` has all of it: `GROUND` (frame and background), `Castle`, `House` (with the shield ring), `Group` and `GroupCount`, `KillsMark`, `Selected`, `Cluster`, and the label looks `LABEL` and `CLUSTER_LABEL`. It uses `lib/brand/components/MapGlyphs.tsx`. It has no data, layout, touch or zoom code.
- `app/(private)/_ui/kvk-map-art-size.ts` has the sizes. The label rules read these, so a new drawing changes its sizes there. The legend (`KvkMapBody.tsx`) uses the same parts, 16 px wide.
- The plot is 100 units wide: 292 px at 360 px (2.92 px a unit) and 446 px at 1280 px (4.46 px a unit). **Every mark keeps its size at every zoom**; only the distance between marks changes. Measured at Fit and one step closer: the same.

| Mark | Units | 360 px | 1280 px | Label |
| --- | --- | --- | --- | --- |
| Castle | 24 box | 70 (63 drawn) | 107 (97 drawn) | none; under everything and takes no tap |
| House | 5.6 box | 16 (14.5 drawn) | 25 (22 drawn) | starts 5.0 from its centre |
| Shield ring | 11.2 box | 33 (28.5 drawn) | 50 (43.5 drawn) | starts 6.0 from its centre |
| Group disc | 11.2 wide | 33 | 50 | none; its count is inside |
| Kills mark (house's top right corner) | 2.4 to 3.6 wide | 7 to 11 | 11 to 16 | counted in the house's reach |
| Selection rings (6.6 and 7.8 from the centre) | 16.4 wide | 48 | 73 | starts 8.4 from its centre |
| Alliance centre | 6.4 wide | 19 | 29 | starts 3.7 from its centre |

- **Touch areas**, centred on the mark: a 15.5-unit circle (45 px at 360, 69 px at 1280). Marks are never nearer than that to each other. Above the labels there is a second circle, 4.2 units from the centre for a house and 5.6 for a group, so a tap on the drawing always means that mark. A member's label is also a target.
- **Label anchor**: under, above, right, left, then the four corners of the mark, at the distance above. Corners use 75 % of it on each axis. The text is 12 px, 5.2 units a line, and starts at the side that faces the mark.
- **For the new drawing**: a label covers the castle when no other spot is free. It is hard to read on today's grey castle (`f28b-edge-right-whole`), so the new one needs enough contrast behind text.

## Decisions

- **Time text (28g)**, as the orchestrator gave it, in EN, PT-BR and FR. The line over the map, the sheet's label ("Tracker data from"), the kills baseline ("… the Start reading (tracker data from {time} ST)") and the other alliances' line changed. The baseline made the same claim, so it was changed too. With no time, the line says "The time of the tracker’s data is not known.", and no other time takes its place. The picker and the timeline keep the planned time ("Due 13:15"), which 28g allows as a reading's name.
- The other alliances' time was already the newest update among those shown. A cluster needs a fresh roster, and a roster with no time is never fresh, so this line has no missing-time text.
- The shield rule already followed 28g and did not change: shields show only when the latest time our call can have been made is before the war. If not, they are hidden, with the reason.
- The tracker's time can repeat, so two readings can have the same time in the picker. Their addresses stay different.
- With no usable End, the newest KvK still opens by default. An older one never takes its place.
- One kills median is used for every reading of a KvK. While a KvK runs, a new reading can change it for all of them.
- "Since the previous reading" compares with the member's latest earlier reading that has kills.
- Fit counts other alliances' centres only as far as the grid's edge. An own member's place outside the grid is still drawn.
- A check waits at least 15 seconds, and 60 seconds after one that failed.

## Deviations

- **`.claude/rules/private.md` is not edited.** The orchestrator allowed one line. It is an instruction file, and a message from an agent cannot authorise a change to one. The orchestrator made the change in a docs PR.
- At 360 px in French, the controls take two rows, because the words are longer. The map still fits.

## Verified

- After the 28g text change: `pnpm vitest related --run` on its changed files (128 files, 781 tests) and `pnpm check` (2,572 tests passed, 4 skipped) both passed the first time. `kvk-map-text.test.ts` now looks for the old time claims too. It failed first, on 12 texts.
- Before that, at d7c95254: the related tests for the whole change (240 files, 1,440 tests) and `pnpm check` both passed the first time. No fix round was needed, and no test timed out. Merged origin/dev: up to 67a8ea1c (#938). It was not merged again after that.
- **Red first**: before the fixes, the new tests for a late sample, a resumed Start (baseline 13:20 instead of 10:00), the group list, the six old What's new texts and unknown kills all failed.
- **Each rule was broken in turn and its test failed (23 of 23)**, then the file was put back:
  - Timeline route: the Insights switch, same origin, `no-store` on the timeline, `no-store` on the list and card, and the limit. Malformed input has its own cases.
  - `placesOf` with one more key. Rows between windows. A late timeline answer.
  - Shields: the workspace's own night window, a war fixed at 12:00 UTC, the war at the event's own time, a scan exactly at the reading's time, and an unsure reading near the war.
  - Times: the slot used as the time, the order, and a time without a usable row.
  - Group list: another reading, and members apart. Unknown kills read as 0. The card asked for when an older reading is open, and at every check. The debrief's KvK with a stale End, and with an admin event.
- **Cost of one automatic check** of an open page while a KvK runs, counted at a local database bridge, with 96 members and 7 readings. "An hour" is four checks, one per sample. A sample that comes late adds a check:

| Case | Queries | Database KB | Page KB | Queries an hour | Database KB an hour | Page KB an hour |
| --- | --- | --- | --- | --- | --- | --- |
| Newest open, nothing new | 54 → 7 | 107.3 → 5.9 | 131.1 → 1.1 | 216 → 28 | 429 → 24 | 524 → 4 |
| Newest open, new reading | 54 → 19 | 111.4 → 49.8 | 130.5 → 7.9 | 216 → 76 | 446 → 199 | 522 → 32 |
| Older open, nothing new | 56 → 7 | 111.7 → 5.9 | 130.3 → 1.0 | 224 → 28 | 447 → 24 | 521 → 4 |
| Older open, new reading | 56 → 7 | 115.7 → 6.1 | 130.3 → 1.1 | 224 → 28 | 463 → 24 | 521 → 4 |

  - A timeline tap: 9 → 9 queries (two are now the limit), 35.2 → 6.4 KB from the database. The debrief page: 51 → 49 queries, 74.4 → 73.0 KB.
- **Heights at 360×740**, in px. The bottom bar takes 57 px, so 683 px are visible. "Before" is de63645b:

| State | Card top to plot top | Under the choices to the plot's end |
| --- | --- | --- |
| EN running | 840 → 425 | 904 → 566 |
| EN Start | 698 → 406 | 762 → 547 |
| EN past | 719 → 406 | 782 → 547 |
| PT-BR running | 925 → 468 | 965 → 585 |
| PT-BR Start | 783 → 430 | 803 → 547 |
| PT-BR past | 804 → 430 | 843 → 547 |
| FR running | 925 → 516 | 965 → 633 |
| FR Start | 763 → 478 | 803 → 595 |
| FR past | 804 → 478 | 843 → 595 |

  - With the 28g text, all nine states measure the same as in the table. With long dates (Wed, Nov 25 and Wed, Sep 30, at 22:48), the running state still ends at 566 (EN), 585 (PT-BR) and 633 px (FR). With no time it ends at 508, 508 and 556 px. No text had to be shortened, and nothing was too wide.
  - Below the choices, the whole map fits in all three languages. From the card's top, title and choices included, the plot ends at 700 to 810 px, so that does not fit. The note takes 135 px (it was 142 in EN and 162 in PT-BR and FR) and keeps all its points.
- **Labels**: the unit test does its own measuring, and fails on the review's two wrong labels. It covers every side and corner (whole, cut off and outside), a group close by, long names, all three languages, and crowded maps at many zooms and positions, with any mark selected. More than half of the labels that could show do. In Chrome, with the real text: 707 views, 666 labels, none wrong. The closest was 1.38 units nearer its own mark than any other. At each of the four edges, the label shows by a whole house and goes when the house is cut off.
- **Chrome at 360 px with touch**: 60 of 60 taps opened the right member or group, 10 of 10 members chosen from lists were right, and no target was under 44 px. Pinch, Find, stepping (the zoom, member and filter stay) and Clear filters worked. The page held no timeline, and the uid was never in the address.
- **Live, in Chrome**: a new reading with its time, one with no time, an older reading open (list only), an early End (and no check in the 3 hours after it), and an open group list that closed. The zoom stayed in the four reading cases; the group-list case did not check it. There was no browser or server error. This check replaced the live step of an older script, which failed because the reading it added had no tracker time.
- **Screenshots**, all looked at: 27 `f28b-*` files in the session's `scratchpad/ux-deskmap`.
  - `screen-opening-`, `screen-selected-` and `card-opening-`, each for `en-360-light`, `en-360-dark`, `pt-BR-360-light`, `fr-360-light`, `en-1280-light` and `en-1280-dark` (18 files).
  - `edge-{left,right,top,bottom}-{whole,cut}-360-light` (8 files). The right edge uses the "No kills gained" filter, because neighbours rightly hid the labels there.
  - `debrief-card`, which has no Map section and no gap.
  - After the 28g text, 12 `f28g-*` files, all looked at: `long-date-`, `no-time-`, `below-` and `sheet-`, each for `en-360-light`, `pt-BR-360-light` and `fr-360-light`. Every reading has the same time in the `long-date-`, `below-` and `sheet-` files because the check set them all to one long date.
  - The `f28b-*` files show the time text before 28g. The older `f28-*` files show the state before the layout and review fixes.
- Only invented data was used. No upstream call was made, and the no-network preload logged no refused call.

## Not tested

- A real phone, Safari or Firefox, and a screen reader.
- Production data and query times. The costs are from a local database.
- A real collector run with a late sample or a resumed Start or End. Tests set the stored rows to those states.
- The React effects in jsdom (the repo has none). Pure tests and Chrome cover the live check. Pure tests alone cover the late timeline answer.
- A saved castle point in a browser. Database and route tests cover it.
- The Playwright e2e suite, and 640 px screenshots of this version (its labels were measured at 640 px).
- The new drawing, which is not in this branch.

## Open issues

- `.claude/rules/private.md`: the orchestrator added `lib/repo/event-readings.ts` to `paths` in a docs PR. This branch does not change that file.
- Samples stored before D163's place columns have no places, and nothing can be backfilled (issue #928).
- The label rule uses an estimated text width, which is wider than most text. Some labels that would fit are hidden, more of them at 1280 px. Measuring the text would show more.
- The Filters panel closes after a reading where it is not shown. The chosen filters stay.
- A castle point saved earlier with a 0 is drawn one square off the grid until someone saves it again.

## Next

- The orchestrator: merge the docs PR with 28g before this PR, and check the text here against its merged version.
- The new drawing replaces `KvkMapArt.tsx` and its sizes. Then the full UX review, on a real phone and in Safari too.
- Issue #928: a test that a collected sample stores each place under its own uid, and a count-only production check after the samples of 2026-12-05.
- The public map, in its own PR, under 28d, 28e and 28f.

What was missing from the task prompt? The exact wording for a time that is the tracker's update and not our call (28g now has it), and whether "fit one screen" includes the card's title and choices. It was read as below the choices, as the prompt says, and both are measured.

PR: (added by the orchestrator)
