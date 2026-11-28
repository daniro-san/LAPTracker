# feat/kvk-map-through-event — the officers' KvK map at every reading of the event, also while it runs

Desk only, for the workspace's own alliance. The public map is a separate PR.

## Built

- **Reading picker** on Insights → KvK map: Start, each sample and End, in server time. It has 44 px ‹ › links and a select (`KvkReadingSelect.tsx`). The choice is `?reading=` (`start`, or the sample's slot as an ISO time). The other charts' levels stay in the address.
- **Default reading**: the newest reading while the KvK runs, and the End once it is stored, also an early End.
  - The End's address has no `?reading=`. Every other reading has its own value, so a shared link keeps its reading when a newer one arrives. An older reading of a running KvK also has a "Latest reading" link.
- **While the KvK runs**:
  - `runningEvent` in `lib/repo/event-readings.ts` picks the event, not `newestStartEnd`. The event's Start has finished and no finished End is stored. It is not manual, a test or admin-only, its list holds the alliance, and `isKvkDay` keeps it. The alliance needs no usable row.
  - A late End is waited for as long as `homeEvent` waits: `SNAPSHOT_WINDOW_MIN` plus one tick. Finished events keep the old rule (`newestStartEnd`).
  - The newest reading shows "So far, as of HH:MM server time (ST)."
  - `LiveRefresh` refreshes the page when the next reading is due (`nextReading`). Past that wait it looks for a late End every 2 minutes, until the event stops counting as running.
- **Baseline line**: names the Start's time, or says the alliance's Start was not read, so kills since Start are not known.
- **Members**: each reading shows every own member it has a place for, and never an older place. Start and End places come from those rows' `raw_json`. Sample places come from the sample's arrays, matched to `member_uids` by position. A missing, stale or failed sample row counts as not read. `eventEndPlaces` moved into `event-readings.ts` unchanged, because `workspace-rosters.ts` was over the line limit.
- **Reads**: stored rows only, with no upstream call and no read per member. `eventReadings` runs two statements to pick the event and three bounded to that event and alliance.
- **Kills**: the readout line shows kills gained since Start and since the previous reading. The kills bands and the near/mid/far rows use kills gained from Start to the chosen reading (`lib/private/kvk-map-through.ts`).
- **Member timeline** in the sheet (tap a house): reading, place, kills gained, might change.
- **Not read**: members with no place have no marker. They are in a list, and after the placed members in the readout, as "not read at this time". The scene is drawn even when nobody is placed.
- **Switching readings**: zoom, layers, filters and the chosen member stay, also after a live refresh. The scene and the readout keep the member by uid. A chosen member who was not read stays chosen, with their timeline. The shared `Readout` has an optional item `id` for this; charts without ids work as before.
- **Other alliances' clusters** show at the default reading only, with their daily update's date as before. They are hidden at every other reading.
- Desk copy in EN, PT-BR and FR. The caption still says the map shows where members were, "not where they fought". The readout, sheet and lists that show names or places are inside `ph-no-capture`.

## Decisions

- "Since the previous reading" compares with the member's latest earlier reading that has the figure, so a missed sample does not hide a gain. Kills changes are never below 0, as on the map before. Might changes can be negative.
- The not-read list covers everyone seen at any reading of the event, including members who joined or left during it. At the End it can be longer than the existing "had no place" count.
- A failed End ends the running state. The map then shows the newest event with a fresh Start and End. An End read still in progress does not end it, unless the alliance's fresh End row is already stored.
- No event reading stores a shield. The End keeps its scan from before the KvK, with its "as of" time. Every other reading shows no shield bubble and says "Shields: this reading stored none."
- The live line says "server time (ST)", because `dictionary.test.ts` requires ST in any line that spells out server time.
- Hiding the clusters was chosen over a second label, as the simpler option.

## Deviations

- The card's title is now "KvK map, reading by reading", because the old title named the End.
- The clusters' centres still come from daily rosters (D163, issue 817). Members' places never do.
- The competitor's map page was not opened, because the existing scene was reused.

## Verified

- After the second merge of origin/dev and the last code change: `pnpm vitest related --run` on the changed source files (163 files, 939 tests) and `pnpm check` (2,483 tests passed, 4 skipped) both passed.
- Two fix rounds in the last part: lint limits and strict types (a rename missed in that fix was corrected with it), then the ST wording above.
- Tests cover:
  - a KvK with only a Start, one mid-event with samples and no End, and one ended early; the end of the wait for a late End; a Start that missed the alliance; a newest reading that missed the alliance shows nobody; a chosen older reading stays chosen;
  - places matched by uid, no other alliance's members, and daily reads never used for places (with a positive control that the daily read was present);
  - missing, stale and failed rows, absent members and null places shown as not read;
  - kills since Start and since the previous reading; shields at the End only; clusters at the default reading only;
  - the scene keeps its state for a member whose position in the list changed or who was not read, and the readout's lookup by id.
- Not checked: the page in a browser (360, 640 and 1280 px, dark mode), including a real refresh and a step between readings. The tests check the state functions and the rendered HTML, not browser navigation. The queries were not run on production data. No upstream call was made.

## Open issues

- The public map is not built. Its rule change (D163 amendment 2026-11-28d, CLAUDE.md, `.claude/rules/private.md`) is the orchestrator's docs PR. This branch changes no rule file, flag, `lib/queries` file or blocked-key guard.
- A link to a reading works while its KvK is the one the map shows. After the next KvK starts, an old sample's link opens the new KvK's default reading, and `?reading=start` opens the new KvK's Start.
- Samples stored before D163's columns existed have no places, so everyone shows as not read at those times. Their kills still count.

## Next

- Privacy review and UX review before merge (the orchestrator). In a browser, check the four-column timeline at 360 px, and that zoom, filters and the chosen member stay after a step and after a live refresh.
- Public map, in its own PR after the rule is on dev: places only once a KvK's End is stored, never live.
- Possible follow-up: put the event in the reading's address, so an old link keeps its KvK.

What was missing from the task prompt? What to show for shields at readings that store none, how long a KvK with no End counts as running, and whether a link must outlive the next KvK.

PR: (added by the orchestrator)
