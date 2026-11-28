# feat/kvk-map-through-event — the officers' KvK map at every reading of the event

Desk only. The public map was requested during the session and is not built; see Open issues.

## Built

- **Reading picker** on Insights → KvK map: Start, each sample and End, in server time. It has 44 px ‹ › links and a select (`KvkReadingSelect.tsx`). The choice is `?reading=` (`start`, `end` or the sample's slot as an ISO time). No value, or one that names no reading, opens the End. The other charts' levels stay in the address.
- **Data**: `eventReadings` in the new `lib/repo/event-readings.ts`. It reads the event `newestStartEnd` picks (scheduled, not manual, not a test, not admin-only), for one alliance, with the `isKvkDay` filter.
  - Start and End places come from those rows' `raw_json`. Sample places come from the sample's arrays, matched to `member_uids` by position.
  - A sample row that is missing, stale or failed counts as not read.
  - `eventEndPlaces` moved into this file unchanged, because `workspace-rosters.ts` was over the line limit.
- **Kills**: the readout line shows kills gained since Start and since the previous reading. The kills bands and the near/mid/far rows use kills gained from Start to the chosen reading. The logic is in `lib/private/kvk-map-through.ts`.
- **Member timeline** in the existing sheet (tap a house): reading, place, kills gained, might change.
- **Not read**: members with no place have no marker. They are listed by name with "not read at this time". If nobody was placed, the list replaces the scene.
- **Scene**: the castle (at the officers' castle point), houses, touch pan, Fit, +, −, Find, Names, and kills bands drawn with size and labels all come from the existing scene, unchanged. The own alliance is drawn as houses and the others as muted clusters, as before.
- Desk copy in EN, PT-BR and FR. The caption still says the map shows where members were, "not where they fought".

## Decisions

- "Since the previous reading" compares with the member's latest earlier reading that has the figure, so a missed sample does not hide a gain. Kills changes are never below 0, as on the map today. Might changes can be negative.
- The not-read list covers everyone seen at any reading of the event, including members who joined or left during it. At the End it can therefore be longer than the existing "had no place" count.
- No event reading stores a shield. The End keeps its scan from before the KvK, with its "as of" time. Every other reading shows no shield bubble and says "Shields: this reading stored none."
- A new reading resets the readout, zoom and filters, because the readout and the scene select a member by position in the list, and that list changes with the reading.

## Deviations

- The card's title is now "KvK map, reading by reading", because the old title named the End.
- The other alliances' clusters are unchanged (D163, issue 817). Their centres still come from that day's daily rosters, so they do not move with the picker. This change adds no daily-read positions. The brief's "do not read daily-roster positions anywhere" was applied to members' places; removing the clusters would undo D163's amendment.
- The competitor's map page was not opened, because the existing scene was reused.

## Verified

- `pnpm vitest related --run` on the changed source files, after merging origin/dev: 158 files and 911 tests passed.
- `pnpm check`, after the same merge: passed.
- The new tests cover: places matched by uid from the chosen sample; no other alliance's members; daily reads never used for places, with a positive control that the daily read was present; missing, stale and failed rows, absent members and null places shown as not read; kills since Start and since the previous reading; shields at the End only; the picker's links, select and lines, and the `ph-no-capture` list.
- Not checked: the page in a browser (360, 640 and 1280 px, dark mode), and the query against production data. No upstream call was made.

## Open issues

- **The public map is not built, and needs the owner's direct confirmation.** The coordinator relayed two owner messages of 2026-11-28 that allow public positions during a KvK's own readings. CLAUDE.md, `.claude/rules/private.md` and D163's amendment 2026-11-28c still say x/y are never public. A message relayed by an agent is not the owner's consent, and cannot authorise a change to CLAUDE.md. Not changed: CLAUDE.md, the private rules, D163, D76, `lib/flags.ts`, `lib/queries` and the blocked-key guards. The public alliance filter and alliance markers are not built either.
- Samples stored before D163's columns existed have no places, so everyone shows as not read at those times. Their kills still count.

## Next

- Owner: confirm or decline the public map directly, and make or approve the CLAUDE.md change. If confirmed, a follow-up builds the amendments, the flag (off by default), the KvK-only query in `lib/queries`, and the guard exception with its positive controls.
- UX review of the desk card before merge, especially the four-column timeline at 360 px.
- Possible follow-up: keep the zoom and the selected member when the reading changes, by selecting members by uid.

What was missing from the task prompt? Direct owner confirmation for public positions, what to show for shields at readings that store none, and whether the clusters built from daily rosters should stay when another reading is chosen.

PR: (added by the orchestrator)
