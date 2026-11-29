# feat/kvk-map-through-event — the desk KvK map shows last known places, for running and past KvKs

PR #936, issue #928, under D163 amendments 2026-11-28f (PR #938) and 2026-11-28g (PR #952, which replaces 28f's Time rule). Both are merged into this branch. Desk only, for the workspace's own alliance. The public map is a separate PR. Another agent is designing a new drawing; see "The drawing".

## Built

- **Which KvKs**: `allianceEvents` in `lib/repo/event-readings.ts` lists the scheduled, public events the alliance is read for that have a finished reading. It never lists a manual, test or admin-only event, or another alliance's. `lib/private/kvk-map.ts` drops every Origin of Chaos, by `isKvkDay` and by name (event 9 needs the name check). Running and past KvKs can be opened, also one with no usable End, with a note.
- **Address**: `?mapEvent=<id>&reading=<key>`. Every KvK and reading link names its KvK. A KvK or a reading that is not there shows a notice and no map, and no other one takes its place. With a missing reading the pickers stay, and the reading picker shows "—", so any reading can be chosen. A reading with no KvK in the address is not used.
- **Times** (review M1): a reading has two times.
  - `dueAt` is a sample's slot, or the event's `before_at` or `after_at`. It gives the key, the order and the next check, so a late or resumed run moves none of them.
  - `readAt` is this alliance's own `source_updated_at`. Every time shown uses it: the picker, the line over the map, "Kills so far", the kills baseline, the sheet, the timeline and the shield scan cutoff. With no usable row, or no time sent, the picker and the timeline show a planned time ("Due 13:15"). The line over the map says the same, and never that the alliance was read.
- **Shields**: shown only when the whole call was surely before the war (`shieldNoteOf`). The tracker's time must be before it, and so must the latest time our call can have been made: the end of the run or 20 minutes after the tracker's time, whichever is first. If that is not sure, no shield shows, and a line says the reading may be from after the war started. A sample due at or after the war's start is always after it. The scan is the stored read with the newest `map_updated_at` at or before `readAt`, in the raid's window.
- **Places**: every member with a stored place at the chosen reading is on the map. The others are listed by what the data shows: "no place stored at this reading", "not in this reading" or, when the alliance has no usable row, "no usable reading" (N3). The baseline line said the Start "was not read", also when it was read but stale or failed. It now says the alliance has no usable Start reading.
- **Note and wording**: "Last known place", "Tracker data from …" (28g) and the 28f note beside the map and again at the top of a member's sheet, which covers the map's note on a phone (N2). "No time here is the time of a place." is over the sheet's facts and again over the timeline. The sheet's tracker time also says "(not the time of the place)" in its own row, so a cropped picture still says it. No text says that the tracker was read at the time of its data. There are no paths, arrows or distances.
- **Group list** (review M2): it shows only at its own reading, and only while one mark still holds all its members (`groupOf`). Otherwise it closes, and does not open again by itself.
- **Labels**: a label is drawn only when its whole mark is inside the plot and every line of the label is nearer its own mark than any other house, group or alliance centre, also one that is cut off. The text is held to the side that faces its mark. If there is no such spot, the label is hidden. The other alliances' labels follow the same rule.
- **Nobody selected**: the map opens with no ring and "Tap a house or use Find". Both steps start with the first member by name. The selected mark has two plum rings. "No kills gained" is said once. In `Readout`, items with an id never use the address fragment, and an item that is gone selects nobody.
- **Reading row**: while an older reading of a running KvK was open, the "Latest reading" link squeezed the picker to 46 px, over the › step, so the reading's name could not be read. The picker and its steps now stay on one line. On a phone, the link is under them.
- **Phone layout**: the note, one row of controls (Fit, +, −, Find, Names) and the plot come right under the choices. Filters and the other lines are under the map, and the castle form is closed. Filters and the castle form use a plain `<details>`: `Disclosure` is a menu that closes on a tap outside it, so a tap on the map would close Filters.
- **Live checks**: the open map asks `GET /api/w/[slug]/insights/kvk-map?part=list`, the list of readings with no member. Insights is not reloaded, and nothing is cached. Checks stop when the KvK is no longer running.
  - **One reading, one set of data (N1)**: the list has a state for the KvK and for each reading (`stateOf`): its key, whether it is usable, `readAt`, the run's end and the id of its `alliance_snapshots` row. `found` says whether the reading asked for is there. The collector never changes a row; it deletes it and inserts another. So a new id also shows new data with the same time, and no full answer is read.
  - Only the list is replaced when every state is the same: the same KvK state and the same readings, in the same order (`sameStates`). Any difference loads the whole card, whichever reading is open, also when only a later reading was added (R1): an older reading's kills bands, filter words and people use the later readings too. If the card does not load, the old list, version and map all stay, so a timeline asked for from them is refused if the readings changed.
  - **What stays when the card loads again at the same reading**: the reading, zoom, layers, filter choices, the person in the readout, an open sheet and its scroll, Find and what was typed, open Filters and open lists of people with no marker, and the focus, as far as the new data allows. People are followed by uid, also when a name changes. While an open sheet's timeline is asked for again, its old rows are hidden but keep their height. Try again stays during the next request. At the KvK's End, the "Latest reading" link goes. If it had the focus, the reading picker gets it.
  - **What cannot always stay**: a person's house if the new bands put them outside the filter (the readout and an open sheet stay); an open group list whose people no longer share one mark; and, when the open reading was the newest, the other alliances, which can also change Fit's scale. A line under the plot (`role="status"`) says that the map's data changed and what that can do. It is true for any change: a reading added, removed or stored again, a resumed run or the KvK's end. If the other alliances go, it also says they are no longer shown. It gives "no longer the newest reading" as the reason only when the open reading was the newest before and is not now. If the open reading becomes the newest again, that reason is removed. That the alliances are gone stays until they are shown again, another reading is opened, or the open reading goes. The rest stays until another reading is opened or the open reading goes. If that reading comes back, the line starts empty. "No member on the map matches the filters" is now under the plot, because above it, it moved the plot by 72 px.
  - When the open reading is gone, the card shows the notice and no places. When every reading is gone, the route answers 404 and the card does the same, and looks again every 5 minutes while the KvK was running. The map comes back when the reading does.
  - A timeline is asked for with the version of the list's readings (`versionOf`, a hash of the states). If the stored readings differ, the answer is 409 `changed`. The card then checks at once, also for a past KvK, and the timeline is asked for again.
  - **After a failed check (N4)**: the next one is after 60 s, then 2, 4, 8 and 15 minutes, and 15 from then on. The usual wait applies again after a check that works.
  - **Tab switching (N5)**: once a check has started, showing or hiding the tab starts no other.
- **Rows and their members together (N6)**: `eventReadings` reads the rows, members and places in one statement, so a re-run cannot take a row's members away between two steps. A row is usable only with its members: at least one member row for a Start or End, and for a sample, uids and names of the same length, with every other stored array as long as they are. The rule is in the join that `eventReadings`, `readingTimes` and `memberReadings` share, so all three agree. It does not use `member_count`, the tracker's own count, which can differ from the stored members and is null on failed rows. It does not know how many Start or End member rows there should be, so a Start or End with only some of them counts as usable. The collector writes the row and its members in one transaction, so this should not happen.
- **Timeline**: `POST` on the same route. `memberReadings` picks that one member in SQL, in one statement. The limits use the existing `recordFailure`, whose keys can be anything: 200 per officer and 600 per workspace, per 15 minutes. Each request counts before it is read, so failed ones and retries count too. One over the officer's limit does not count for the workspace. Each limit costs two statements.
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
- A check waits at least 15 seconds.
- **The cost of R1**: a later reading loads the card also for an older one, so it costs 19 queries instead of 7, about once per sample for each open desk. Checks with nothing new stay at 7. One request for both parts could save some repeated queries, but the route would then need to compare states itself. That is not a small change, so it was not done.
- If the card cannot be loaded after a change, the old picker and the old map both stay, so they still agree, until the next try. If the reading is gone, the list is enough to remove the map.
- The timeline shows only the readings in the card's picker. A reading stored since the last check gives 409, and the card checks first.
- While no map is shown after a missing reading, the castle form shows only if the page had a map when it loaded.

## Deviations

- **`.claude/rules/private.md` is not edited by this branch.** The orchestrator allowed one line. It is an instruction file, and a message from an agent cannot authorise a change to one. The orchestrator's docs PR changed it, and the merge of dev brought that change.
- At 360 px in French, the controls take two rows, because the words are longer. The map still fits.

## Verified

**The privacy check after the review of 3ca4c0b2 (P1).** Where it differs from the lines below, this part is the newer one. Only the e2e seed and tests changed, not the app.

- **The gap**: 3ca4c0b2's nine-digit scan missed three ways to write a number that the old six-digit scan (dev 40ff8bb1) found: `toPrecision(6)` ("7.13579e+8"), a value divided by 1,000 ("713579.1025"), and a 32-bit float (b's average X for members 1 and 2 becomes 824681088, outside 100 to 999). In the reviewer's 93,696 cases (61 formats, 64 answers), 2,520 that the old scan found were missed. The scan found 5,355 that the old one missed.
- **The fix** is the one the reviewer tested. The scan's patterns, the hundreds and the places are the same as in that version:
  - `square()` also finds the thousand followed by `.` or `,` and decimals, and the number with an exponent: `7.13579…e+8`, also with a comma or without the `+`.
  - Every place is in the lower half of its thousand: X is `101 + k²` and Y is `311 + k²`. Rounding to six digits then never goes up to the next thousand.
  - The hundreds are 0 to 2 for X and 3 to 9 for Y, so 000 to 099 is found too.
- **Old and new scans**:
  - The reviewer's 93,696 cases: 0 found by the old scan and missed by this one, and 9,198 found by this one only.
  - 72 ways to write a number, for one member and every group of 2 and 3 (168,480 cases on a public page, the board and a map page): 0 and 26,795.
  - Every possible group's average, and the same rounded down, up, to 10 and to 100 (43,500 values): the old scan missed 9,210 and this one 0.
  - No average of any group (4,095 for a, 255 for b) is outside its thousand, also as a 32-bit float or rounded to 10, 100 or six digits.
  - The added patterns match nothing in 82 saved answers, and their digits are nowhere in the code outside e2e.
- **New tests**: one for each of the three formats. Each covers both alliances, one member and averages of 2 and 3, on `/events/2`, the board, the map page and the map API's card. The exponent test covers `toPrecision` with 6, 7 and 8 digits, and an exponent with a comma and no `+`. The block-limit test now also checks 10, 100, a 32-bit float and six digits. A shortened number can be reported as X, Y or both, so these tests and the older "however it is written" test need at least one report, all for that alliance's X or Y. Reporting nothing, or another alliance, still fails them.
- **Checks on this code, before dev was merged**, with production builds from the e2e suite:
  - The changed specs (isolation, desk, desk-insights), phone and wide: 62 passed, 1 skipped, 0 failed.
  - The 14 leaks in the table below, put in again one at a time: all caught, with the same failed tests and reports as in the table. Every file was put back byte for byte.
  - Both map tests and all the scan tests, with the clock moved for the runner, build, servers and the database's `now()`: 18 of 18 passed on 2 December (a normal week) and on 9 December (an Origin of Chaos week). The browser's clock was not moved, because these tests use no browser.
  - The RSC type check: when the request gets the HTML page, both map tests fail on its type. Without the type check, both pass. The spec was put back byte for byte.
  - Each part of the fix was undone on its own before the stop, and a scan test failed each time. This was not run again after the exponent pattern was changed to the reviewer's.

**The merge of dev at a568605e (#965 and #966).** There were no conflicts, and every file that dev changed is the same as on dev. #966's growth charts and this branch's `Readout` both keep their rules. The growth charts' readings have no id, so they still use their position and the `#at-…` address. The map's members have an id, so the choice follows the member and the address does not change. The related tests (15 files, 89 tests) pass. The later checks on the final commit are in the orchestrator's report, so that no commit follows the one they ran on.

**The privacy check after the review of fdd4e1ff (T1, T2 and the RSC type).** Where it differs from the lines below, this part is the newer one. Only the e2e seed and tests changed, not the app.

- **T1, averages**: fdd4e1ff looked for each member's place and for full rosters' centres, so it missed averages of other groups. In the old seed (dev 40ff8bb1), all members of an alliance had one place, so any average was that place. Now every place of an alliance is in one thousand: 713,579,xxx for a and 824,681,xxx for b, with X from 100 to 499 and Y from 500 to 899 (`SQUARES`, `placeOf`). (P1 above has the present ranges.) The scan flags **any** number from 100 to 999 in that thousand, also with decimals or thousands separators. An average is never outside its members, so this covers every group. Values rounded to 10 or 100 stay in the range too.
  - On the two map answers, only the whole `"clusters":[…]` list is taken out before the scan, as plain or escaped JSON. It must be exactly the other alliance's tag, member count, X and Y for a seeded KvK, and nothing more. All the rest of the answer is scanned. The same centre anywhere else is a leak. This includes the same numbers outside the list, another label, one more centre, one more field, or the desk's own centre. The separate centre check was removed, because the block finds a centre too.
  - **Nine digits, not six**: a first try with 713,xxx and 824,xxx had false matches on public pages. `5f:I[824896,[…` is a module id of Next's bundler, and it changes with the build. Any six-digit block could match one, so no part of the answer is skipped, and the numbers are longer instead.
  - **RSC text in the browser**: `text/x-component` names no charset, so Chrome's RSC text reached the scan as UTF-8 read as windows-1252 ("MSH Â· 8", "29 fÃ©vr"). The exact list did not match, and "29 févr" and figures with no-break spaces could not be found in those answers, on dev too. The scan now turns such text back into UTF-8 (`rscText`). It is strict, and a text that was not read that way is not changed. ASCII text does not change.
- **Old, fdd4e1ff and new, on the same kinds of value**: 28 ways to write a value, 14 kinds of answer, both sides as viewer and as owner, with one member and averages of 2, 3, 7 and every other size.
  - Every possible group's average, and the same rounded down, up, to 10 and to 100 (43,500 values on a public page): the old scan missed 9,210, fdd4e1ff 42,926 and the new one 0.
  - The old and new scans found 100% in JSON, escaped RSC, arrays, X or Y alone, text, rounded down and up, 1 and 2 decimals, the five separators, EN, PT-BR and FR numbers, CSV, after a tab in JSON, with a minus, and in an attribute. fdd4e1ff also found 100% for one member, but only 0 to 4% for averages. Rounded to 10: old 46 to 63%, fdd4e1ff 0 to 17%, new 100%. Rounded to 100: old 0%, fdd4e1ff 0 to 1%, new 100%.
  - No form, group or answer is found less often by the new scan than by the old one. None of the three finds "713.6K", a number next to letters ("x713579px") or an exponent.
- **T2, dates**: from 6 to 12 December (and every 4 weeks), event 2 is an Origin of Chaos, so the newest KvK is event 1. The two map tests now choose the KvK with `isKvkDay` (`kvksOf`). Its centre comes from the seeded roster of that KvK's own day, with the leaver and without the joiner for event 1 (`centreOn`). It never comes from the app's answer. On fdd4e1ff's tests with 9 December, the same two tests failed.
  - The date runs moved the clock of the runner, seed, build, servers, browser and the database's `now()` together, to 15:00 UTC. They ran isolation (phone), desk.spec and desk-insights (phone and wide) on 2 December (a normal week), 6, 9 and 12 December, and 3 January. The seeded events and `now()` were checked each time. **Both map tests passed on all five dates, with 0 privacy reports.**
  - desk.spec's member card test, which fdd4e1ff changed, passed on all five dates. On 2 December, "a's desk" in isolation.spec hit its 30 s limit while the load average was above 20. Isolation alone on that date passed (32 of 32).
  - Two older tests fail on some dates, on phone and wide. They fail the same way with dev's app and dev's tests (40ff8bb1) on the same dates, in the same date setup. They are follow-ups: desk.spec:69 (Home) on 2, 6 and 9 December and 3 January, and desk-insights:508 (KvK recovery day) on 6, 9 and 12 December and 3 January. The second one looks for the older KvK in a closed row, but in an Origin of Chaos week it is the newest. The cause of the first is not known. The date setup could also cause it. On the real date, both pass.
- **The RSC test** also needs the answer to be `text/x-component` (the HTML and JSON answers are checked for their types too). Proof: with the `rsc` header removed, the server sends the signed-in HTML page. Both tests then fail on its type. Without this type check, they pass on that HTML. The spec was put back byte for byte.
- **New tests** (isolation.spec went from 28 tests to 32): places and the averages of 2, 3 and 7 members are found on the map page, map card, every other desk answer in the list, board, Me, export and public pages. These are checked for both alliances, so our own members' averages on the board and public pages are included. X and Y are also checked alone. More tests cover each way to write a number on the home page, board and map, each side's exact centre with averages beside it, every list that is not exact, and the RSC text.
- **Leaks put into the app**: each was built for production and caught, and each file was put back byte for byte (14 of 14). All 14 were type-checked before these runs. They use rows stored in the local database:

| Leak | Failed tests | Reported |
| --- | --- | --- |
| 1. Page: another alliance's member's place | 11 | a.x, a.y, b.x, b.y |
| 2. Page: the other side's last online | 11 | last online |
| 3. Map API: another alliance's member's place | 2 | a.x, a.y, b.x, b.y |
| 4. Map API: the other side's last online | 2 | last online |
| 5. Board: our own last online | 3 | last online |
| 6 and 7. Page: average of 2, and of 3, of another alliance's members | 11 each | a.x, a.y, b.x, b.y |
| 8 and 9. Map API: average of 2, and of 3, of another alliance's members | 2 each | a.x, a.y, b.x, b.y |
| 10. Board: average of 2 of another alliance's members | 3 | b.x, b.y |
| 11. Board: average of 3 of our own members | 3 | a.x, a.y |
| 12 and 13. Public event page: average of 2, and of 3, Moss Hollow members | 1 each | b.x, b.y |
| 14. Public event page: average of 2 Lantern Keep members | 1 | a.x, a.y |

  - The public leaks are on the page that `/events/1` and `/events/2` share. The test stopped at `/events/1`, which it reads first. `/events/2` itself is covered by the scan rules.
- **Results** on 29 November, a Sunday in server time, with a production build:
  - The changed specs (isolation, desk, desk-insights), phone and wide: 59 passed, 1 skipped.
  - **The full suite**, phone and wide: 137 passed, 11 skipped, 2 failed, and **0 privacy reports** in all the answers it scans. The two failures are `public.spec.ts:140` on phone and on wide: expected "28 Nov · 40.7M", received "28 Nov, 14:00 · 37.0M · event reading". This is the known player chart bug on Sundays, which a separate PR will fix on dev. Nothing else failed.
  - Related tests: 1 file, 3 tests. `pnpm check`: 2,638 passed, 4 skipped. Only this file changed after that.
- **Not tested**: the iPhone (WebKit) project, where RSC text may be read in another way. The full suite on the other dates (only the three specs ran there) and other times of day. CI's own build and machine. A map with people on it is still not in e2e.

**The e2e privacy check (CI run 46210588797 at df4c5251).**

- **It had failed on every push of this branch**, with 17 failed tests each time: 8 desk-insights tests on phone and the same 8 on wide, and the isolation test "a's desk". The two failures found first were 2629f0e8 (run 46205271528) and 2e12151a (run 46209262277). The others were 70e84eda (46184991092), de63645b (46191932755), d7c95254 (46196796950), 3912de0e (46197606711) and df4c5251 (46210588797). The `ci` workflow passed each time. Nobody looked at `e2e`. These handoffs said that e2e had not been run locally, and did not check its CI result.
- **The reports have two causes.** The first push reported only places. The "Feb 29" report started at de63645b, so it is a separate cause. b's desk (`/w/msh`) has the same reports about a.
- **Where each value comes from.** On a production build of df4c5251 and a local database, every member of both alliances got their own place and last online day. All 18 Insights answers that hold the map were then read: the HTML, RSC and API card of each desk, in EN, PT-BR and FR. The API list has neither kind of value.
  - `b.x` and `b.y` (on b's desk `a.x` and `a.y`) are `scene.clusters[0].x` and `.y`: the other alliance's centre, from `mapClusters`. With the tags, they were exactly the mean of its places, (620944.5, 671353.5) for b, which is no member's place. In the old seed, every member of an alliance had the same place, so the mean was also every member's place. D163 allows this centre on the desk, for 3 or more placed members.
  - "Feb 29" is `scene.absent[].facts[]`, the sheet's "Last seen in game": 11 people on a's desk and 8 on b's, all from that desk's own alliance (`endOfDayReads` with the workspace's own union id, its newest usable daily roster). No day of the other side was found.
  - The centre comes from the newest server day on or before the KvK with a usable roster. It is sent only with the newest reading. Start, and a reading or KvK that is not there, sent none.
- **What else was checked, with the same tags**: each person's timeline (the other alliance's people get 404), the other desk pages, both boards and Me in three languages, a member's session asking for the map or its API (refused), an officer asking for the other desk (refused), and the public pages and JSON answers listed in the trace, with the shared cache cleared first. This was done with no event places, and again with tagged places in the event rows. No place, name or uid of another alliance's member, and none of its members' last online days, was in Insights, the map API or the other desk and board answers. Names and uids were counted only in the API card. On the public pages and boards, which show names, only places and last online days were looked for, and none were found. Our own last online day was only in Insights and the API card. One hit on `/roll-call` was the script's mistake: "of 11 marked" matched its Portuguese month pattern, which had no boundary at its end. No tag was found in the server logs or in the tables for logs, errors, attempts, posts and feedback. In these runs, analytics and recording were off. In the open sheets of all 12 people, no tagged day, and no name in the sheet, was outside `ph-no-capture`. Each sheet was also inside `ph-mask`. No real recording was made.
- **Why dev passes**: dev draws no map when nobody has a place, and the seeded event rows have none, so it sent neither value. With tagged event places in the same database, dev (40ff8bb1) and this branch sent the same centres, and the same number of own last online facts (11 and 8). So e2e has never read dev's map with data.
- **Nothing was removed from the answers.** The screen uses the values that were checked: all 12 people without a place can be opened with Find, and their sheets show every fact sent. With places inside the grid, the centre is drawn and labelled. Centres are sent with their decimals, as on dev. The drawing uses them, but less detail would also do. The product code did not change.
- **The check is stricter** (`e2e/fixtures/seed-people.ts`, `seed.ts`, `test.ts`; `isolation.spec.ts`; `desk.spec.ts` uses the opened member's own place):
  - Every member has their own place (`placeOf`), and no centre is on a member's place. The check looks for every member's place of both alliances, not for one value. A member's place, our own included, is still a leak on the map's two answers.
  - Centres had a check of their own (`centresOf`). It was replaced (see T1 above).
  - 29 February stays as the day. Its weekday now tells whose it is, because the years differ: Sunday for a, Friday for b. On the map's two answers, only our own side's exact weekday and date are allowed (`LAST_ONLINE`, in EN, PT-BR and FR). The other side's date, and 29 February with no weekday, are still leaks there. Everything is as strict as before on other answers, such as the board, public pages, other desk pages, the debrief, the API's list and timeline, and the export. The year check did not change. No field was allowed on every desk page, no pattern was made looser, and no spec was skipped. The member card's own rule did not change.
  - New tests read both desks in three languages (HTML, RSC, card, list and one timeline). Each must have our own date. The centre must be exactly the expected one, and `x` and `y` may be only in the castle and the centre. They also check all the rules above. Seven tests were added.
  - The new RSC test first failed for a good reason. Next redirects an RSC request, and Playwright's request client drops the session cookie on that redirect, so the test read a signed-out answer. It now asks for `?_rsc` and follows no redirect. The test that our own date is there found this.
- **Each real leak was put into the app, built for production and caught**, and each file was put back byte for byte. Each leak used a row stored in the local database, not a made-up value:
  1. Insights page, another alliance's member's place: 11 tests failed (a.x, a.y, b.x, b.y).
  2. Insights page, the other side's last online: 11 failed. In its first run the build failed on the leak's own type, so no test ran. That run was not counted.
  3. Map API, another alliance's member's place: 2 failed, both on `?part=card`.
  4. Map API, the other side's last online: 2 failed, both on `?part=card`.
  5. Board, our own last online: 3 failed (a's board sweep, and 2 in board.spec).
  - These tests stop at the first language with a leak, EN. Only the rule tests prove that PT-BR and FR dates are caught.
- **Results**: the full e2e suite, phone and wide, on a production build: 135 passed, 11 skipped, 0 failed, with no timeout. The 11 skips are the same number as in the CI runs, where 111 passed, 17 failed and 11 were skipped at df4c5251. Related tests: 1 file, 3 tests. `pnpm check`: 2,638 passed, 4 skipped. After that, only a comment in `test.ts` and this file changed.
- **Not tested**: the iPhone (WebKit) project. e2e still has no event places, so it never reads a map with people on it. Only the local trace covers that, and our own places would need an exact rule there first.

**The status line (the short review of 2e12151a).** Where it differs from the lines below, this part is the newer one.

- origin/dev (with #955 and #948) was merged in 01b28c29, with a merge commit and no conflict. The gates below ran on the merged code.
- `noticeOf` now returns which line applies ("changed", "notNewest" or "othersGone"), and `kvk-map-scene-data.ts` makes the text. The first sentence no longer says that readings were added. The filter and group-list sentences now start with "If", because they are not used in every view, and kills groups are not shown at Start.
- Three focused tests in `kvk-map-live.test.ts`, one per behaviour, were written first. They failed on the old code, but only because it returned text and not a value. So each old behaviour was put back on the new code: 7 of 7 cases made their test fail, and each file was put back byte for byte. These were the old first sentence in each language, the wrong reason, the reason kept after it stopped being true, the message dropped at the next update, and the message kept when the alliances were shown again.
- Related tests: 131 files, 822 tests. `pnpm check`: 2,638 passed, 4 skipped. Both passed the first time, and no test timed out.
- Not tested: the new text in Chrome. The merged code then failed e2e in CI (see the part above), and has since passed the full suite. The `f936r1-notice-*` and `f936r1-pinned-*` screenshots show the old text, and the desk header before #948.

**R1 (the review of 2629f0e8).** Where it differs from the lines below, this part is the newer one.

- **Tests first**: with the old condition, 6 tests failed. The two old expectations now expect the new behaviour. With the probe's numbers, the same person was in the top band on the open desk (median 10) and below it on a new one (median 30). Find, the readout and the lists did not have someone who was only in the later reading. After the new condition, all 26 tests passed. The old condition was put back: the same 6 failed. It was then undone, and the file was identical to before.
- **New tests**:
  - Through the real route: the new median, band and filter words, Find with the new person, and the same reading still open; a card equal to one opened now after one new reading and again after the next; a reading stored between the list and the card; and a card that does not load (the old version's timeline gets 409, and the new timeline has the new list's readings).
  - In the scene: a reading that arrives while the map is zoomed, filtered and has a person's sheet open, or has a group list open, also when a name and a band change. Also the line under the plot.
- **9 of 9 rules, broken one at a time on the final code, made a test fail**, and each file was put back byte for byte: the old condition (unit and route), only the number of readings, the new list kept with the old map, the line (missing, for another reading, not drawn), the filter line above the plot, and a median from the open reading only. The kept timeline height, the lists' keys and the focus move have no unit test. They were checked in Chrome.
- **Gates**: the related tests passed (130 files, 818 tests). The first `pnpm check` had one failure: `cross-workspace.test.ts` timed out at 10 s while the machine's load average was 39. It does not test the map, and it passed alone (4 of 4). Run again with no code change, with the load still above 30, all of `pnpm check` passed (2,620 passed, 4 skipped). No fix round was needed.
- **Chrome at 360×740, in EN, PT-BR and FR, with the same results in each**:
  - A later reading arrived with an older one open, a close zoom, Filters open with a kills filter on, Find open, a person selected, their sheet open and scrolled to 160 px, and the focus on the sheet's link. The reading, zoom, filter choices, person, sheet, its scroll, page scroll and focus all stayed. The filter words changed from 21.2K to 80.8K, and the timeline went from 7 to 8 rows. While it was held back, the old rows were hidden and the scroll stayed.
  - With both bands on, the person's ring stayed. With only the top band on, their house was hidden, the readout still named them, and the page said why. Find found the new person, "not in this reading". The legend was the same as on a desk opened at that time, after one new reading and after the next.
  - A list of people with no marker stayed open with the focus when its count changed. With an older reading open, the page and the plot did not move.
  - When the open reading was the newest, the line also said that the other alliances were gone. The plot moved up by 19 px (EN) and 39 px (PT-BR and FR), because "Kills so far" left the text above it. At the End, with the "Latest reading" link focused, the picker got the focus, and the plot moved up 48 px, the height of the link's line. The page's scroll position did not change in either case.
  - The card failed with a 500: nothing on the page changed. It loaded on a later check.
  - On the same build, the earlier checks gave the same results: the open reading, sheet, failed checks, tab and live checks in English, and the reading row in all three languages. The live check now asks for the card when a later reading arrives with an older one open. One script looked for the sheet's heading in the old place and stopped. It was fixed and run again.
- **Costs**, measured as before: 7 queries and 5.9 KB with nothing new, for the newest or an older reading. A later reading: 17 queries and 48.1 KB with the newest open, and 19 queries and 52.4 KB (7.7 KB to the page) with an older one open. A timeline tap, or a 409: 11. The debrief page: 51 again. The review could not link its two extra queries to this work.
- **Screenshots**, all 21 of this set looked at, in `scratchpad/ux-deskmap`, for EN, PT-BR and FR at 360 px: `f936r1-{loading,sheet,notice}-{both,top}-*` and `f936r1-pinned-*`. "both" and "top" are the kills filters. The `f936r1-{loading,sheet,notice}-{en,pt-BR,fr}-360` files with neither word are from the first runs, where the person was already hidden. They were not looked at and are not evidence. The reading row's `f936-row-final-*` files were only measured.
- **Not tested for R1**: Safari and scrolling by the browser itself there, real phones and screen readers (including how the line is announced), an open native picker when its options change, and a focused Find result that a new person pushes past the first 8. If the whole reading goes, its map and the focus inside it go too; the notice replaces them (N1).

**The re-check of 3912de0e (N1 to N7).** origin/dev was merged once (3f20b9d4, with D170 and D172) and not after that. D172: these are small fixes and rules of this app, so no library was compared.

- **Tests first**: the new tests failed before each fix.
  - N1, through the real route, with an older reading open: after a re-run, the picker said 08:12 and the map 08:15, with the old places. New data with the same time changed nothing. A missing reading still showed its places, and the timeline answered with other data than the map's.
  - N2 and N3: no note or time text in the sheet, the old phrases in the dictionaries, and "not read" where the alliance had no usable row. N4: a failed check always waited 60 s or the usual wait, whichever was longer. N5: one check became three.
  - N6: after the rows changed between two steps, the reading was usable with no members. Incomplete rows were usable too. Limit: there was no count per officer.
- **22 of 22 rules, broken one at a time, made a test fail**, and each file was put back byte for byte. This covers `usable`, `readAt`, the run's end and the row id in a reading's state (the id also through the route), and N7: without `betweenWindows = false` in the End join of `allianceEvents`, an After between windows ends the KvK (`event-readings.test.ts`). The other rules: loading the card after a change, the missing reading, no fallback to the newest, the "—" option, the timeline's version, the note and both time lines in the sheet, the waits and their limit, the tab listener, both parts of the N6 rule, and the officer's limit. This ran before the row and heading layout fixes, which do not change these rules.
- **Gates on the final code, with no fix round**: related tests (136 files, 905 tests) and `pnpm check` (2,613 passed, 4 skipped). Both also passed before the layout fixes. No test timed out. Those layout fixes (the reading row and the timeline's headings) have no unit test. They were measured in Chrome.
- **Chrome at 360×740, in EN, PT-BR and FR, with the same results in each** (production build, local database, invented data):
  - With an older reading and its member's sheet open: after new data with a new time, and then new data with the same time, the picker, the line over the map, the sheet's place and time, and the timeline's row all changed together. Each took one list, one card and one timeline request.
  - With that reading gone: the notice, "—" in the picker, no figure and no names, also after a reload. Start could be chosen from there. In the first page, the map came back when the reading did.
  - In a past KvK, its data changed while the page was open. A tap on a member got 409, then a list, the card and the new timeline, all from the same data. The browser logs that 409 in its console. There was no other error.
  - Failed checks: the waits were 60, 120, 240, 480, 900, 900 and 900 s (one was measured as 65 s in one French run: the test moves the clock in 5 s steps). The map stayed, and after a check that worked, the next was at the usual time.
  - Tab hidden and shown three times during a check: one check.
  - The earlier live checks (new reading, no tracker time, older reading open, early End, open group list) and the opening view, 1280 px light and dark included, gave the same results as before.
- **The sheet at 360×740**: 724 px high, as tall as it can be, so it scrolls. Its content, title included, is 865 px (EN), 886 (PT-BR) and 865 (FR). The note takes 116 px, and the first time line 20. In all three languages, the note and all the facts are on the first screen, and nothing is too wide. Screenshots showed that PT-BR's longer text broke "Abates" into "Abate / s", so the timeline's number headings now stay on one line.
- **Heights, under the choices to the plot's end**: unchanged for the newest reading and for past KvKs (EN 566 and 547, PT-BR 585 and 547, FR 633 and 595). With an older reading of a running KvK open, the link's own line adds 48 px: EN 595, PT-BR 595, FR 643. 683 px are visible. These replace the Start rows in the older table below. There the picker is now 116 px wide in EN, 123 in PT-BR and 125 in FR, with 4 px before ›. It was 46 px and covered it.
- **Costs**, measured as before (one check, 96 members, 7 readings):

| Case | Queries | Database KB | Page KB |
| --- | --- | --- | --- |
| Newest open, nothing new | 7 → 7 | 5.9 → 5.9 | 1.1 → 1.1 |
| Newest open, new reading | 19 → 17 | 49.8 → 48.1 | 7.9 → 8.2 |
| Older open, nothing new | 7 → 7 | 5.9 → 5.9 | 1.0 → 1.1 |
| Older open, later reading added | 7 → 19 (R1) | 6.1 → 52.4 | 1.1 → 7.7 |
| Older open, its data changed | 19 (new) | 48.2 | 9.5 |
| Open reading gone | 7 (new) | 5.7 | 1.1 |

  - A timeline tap: 9 → 11 queries and 6.4 → 6.5 KB, with the same cost for a 409. The 2 more queries are the officer's limit. The debrief page was measured once, at 51 queries (49 before) and 73 KB. Its code did not change in this work. The cause was not looked into: the merge of dev and the page's first load are both possible.
- **Screenshots**, all 21 looked at, in `scratchpad/ux-deskmap`, each in EN, PT-BR and FR at 360 px. On the final build: `f936-sheet-*-{top,timeline}`, `f936-missing-*` (the reading goes while the page is open) and `f936-row-after-{older,missing}-*`. `f936-row-before-{older,missing}-*` show the old overlap.

**Before the re-check:**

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
- The castle form after the open reading goes and comes back, in a browser.
- N6 against a real re-run in production. The tests change the stored rows between two steps, and store incomplete rows. #951 fixes the collector itself.
- The React effects themselves: pure tests with a fake clock and tab, and Chrome, cover them. Two open tabs at once, and a request that never ends, were not tried.
- Reaching the officer's limit in a browser. A route test covers it.
- The new sheet, missing-reading and row states in dark mode, with touch, and at 640 and 1280 px. The mutation checks and the taps, pinch and label measurements were not repeated on the final build (the opening view was).
- Production data and query times. The costs are from a local database.
- A real collector run with a late sample or a resumed Start or End. Tests set the stored rows to those states.
- The React effects in jsdom (the repo has none). Pure tests and Chrome cover the live check. Pure tests alone cover the late timeline answer.
- A saved castle point in a browser. Database and route tests cover it.
- 640 px screenshots of this version (its labels were measured at 640 px).
- The new drawing, which is not in this branch.

## Open issues

- Samples stored before D163's place columns have no places, and nothing can be backfilled (issue #928).
- The label rule uses an estimated text width, which is wider than most text. Some labels that would fit are hidden, more of them at 1280 px. Measuring the text would show more.
- The Filters panel closes after a reading where it is not shown. The chosen filters stay.
- A castle point saved earlier with a 0 is drawn one square off the grid until someone saves it again.

## Next

- **e2e**: give the seeded event rows invented places (a different one for each member), so e2e reads a map with people on it. Allow our own places only in Insights, its API's card and the timeline, and check that another alliance's event places fail there.
- **e2e, other alliances' places on the map**: in that test, also use different event places and roster places for each alliance, so a leak shows which rows it comes from.
- **e2e, older RSC tests**: check that each one that asks for an RSC answer is signed in, with a marker of the real page. A redirect drops the cookie, so a test can scan a signed-out answer.
- **Values that both the old and new scans miss**: a number next to letters, short forms ("714K", "713.6K"), HTML entities between the thousands, Indian and Swiss separators, Arabic digits, an exponent with a capital E, and other number formats. Also dates that do not say 29 February in one of the scan's known formats (such as "02/29", "29.02" or "February 29").
- **`?part=card&part=list`** is a card for the scan but a list for the API, so the scan takes the exact centre out of that answer.
- **A chunk boundary inside the list of centres**: if Next cuts the HTML's RSC inside `"clusters":[…]`, the exact list does not match, and the test fails with no leak. None of the 12 answers checked had this.
- **`public.spec.ts:367`** had an unreadable answer on phone in the reviewer's full run, then passed alone. Its test follow-up is in #969. The cause is not proven.
- **The other alliance's uids**: the new tests look for them in the map API's card only. Also look in the Insights HTML and RSC.
- **Two older tests fail on some dates** (see T2 above): desk.spec:69 (Home) and desk-insights:508 (KvK recovery day). Issue #968 has both. The reviewer found the same errors on dev (33fcf447), so this branch does not cause them.
- **Release gate**: `e2e` failed on every push of this branch while `ci` passed. Check both before a review or a merge.
- **Centres**: how exact a centre may be, and centres close to a member's place. The orchestrator is handling this and D163 separately. Nothing changed here.
- **Find** shows 8 results. A new match can make the focused result the ninth one, so it is no longer shown and the focus is lost. Not fixed here.
- **`kvkMapView`** reads the list of KvKs before the readings, in separate statements. If the End is stored in between, the card can briefly show the KvK's old state (running) with the new readings. This comes from the code and has not been reproduced. Not fixed here.
- **Issue #929: places that must follow the new kills rule.** The kills rule is unchanged here. The review's list was checked against the code, and every name exists:
  - `lib/private/kvk-map-through.ts`: `clamped`, `changeAt`, `stepsOf`, `gainAt` and `newestGain` (both inside `throughOf`), and `medianOf`.
  - `lib/private/kvk-map.ts`: `bandOf`, and `hasGains` (a field set in `kvkMapOf`).
  - `app/(private)/_ui/kvk-map-card-data.ts`: `killsWords`, `baselineOf` and `legendOf`.
  - `app/(private)/_ui/kvk-map-scene-data.ts`: `markWords`, `killsText`, `sincePrevOf` and `factsOf`.
  - The filter values and kills text: `passes` and `linesOf` (`kvk-map-view.ts`), `Filters` (`KvkMapControls.tsx`), `KillsMark` (`KvkMapArt.tsx`), `timelineRows` (`lib/private/kvk-map-words.ts`), and the `legend`, `baseline`, `sinceStart`, `sincePrev`, `sheet.gained` and `timeline` texts in `lib/private/dictionary.insights-map.ts`.
  - The debrief: `thanksOf` (`lib/private/kvk-debrief.ts`) calls `killsTurnout`, which uses `killsGain` (`lib/compute.ts`). It does not call `killsGain` itself. It subtracts kills again for the thanks list, with unknown as 0, so that line must change too.
  - Other callers of `killsGain` or `killsTurnout` found while checking, which #929 should decide on: `lib/private/catalog-posts.ts`, `lib/private/me-parts.ts`, `lib/queries/turnout.ts` and `app/_ui/member-views.ts`. `lib/queries/live.ts` and `lib/queries/carried.ts` have the same rule in their own code. This is not a full search of other kills code.
- The new drawing replaces `KvkMapArt.tsx` and its sizes. Then the full UX review, on a real phone and in Safari too.
- Issue #928: a test that a collected sample stores each place under its own uid, and a count-only production check after the samples of 2026-12-05.
- The public map, in its own PR, under 28d, 28e and 28f.

What was missing from the task prompt? The exact wording for a time that is the tracker's update and not our call (28g now has it), and whether "fit one screen" includes the card's title and choices. It was read as below the choices, as the prompt says, and both are measured.

PR: (added by the orchestrator)
