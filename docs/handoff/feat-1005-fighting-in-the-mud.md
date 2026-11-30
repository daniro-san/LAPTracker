# feat/1005-fighting-in-the-mud

Part of #1005 (phase 1, the officers' desk).

## Built
- `config/kvk-map.ts`: `CASTLE_ZONE`, the castle (500, 500) and the four turrets, south (491, 491), west (491, 509), north (509, 509) and east (509, 491), and `MUD_TILES` = 30. The 30 awaits confirmation from the 2026-12-12 KvK's data.
- `lib/private/kvk-mud.ts`: the rule and its read.
  - `inTheMud`: within `MUD_TILES` of any point, distance = the larger of |dx| and |dy|.
  - `eventSlots` / `kvkMudOf`: the event window is [`event_at_utc`, `event_at_utc` + `KVK_EVENT_MIN` = 240) on the 15-minute grid (`slotOf`): 12:00–16:00 ST, 16 readings. Each row goes to its reading; the newest row per member and reading decides it. A fight reading has at least one member in the mud; M (`fights`) is their number, from the data. Per member: `{ n, notSeen }` over the fight readings only. A member with no row in the event is absent (no data). Per reading: members in the mud, members with a row, and `fight`.
  - `kvkMudView`: one SQL read of the own alliance's `player_reads` (`union_id` = own, the KvK's Start and End uids, `read_at` from the war's start to 7 days after its end). It takes only `observed_at`, `x` and `y` of each `history[]` row, in SQL, and only rows with numeric values inside the war. `sid` is not read: any server counts. x and y stay in this module.
- `lib/private/kvk-debrief.ts`: each `thanks` entry gets `mud: { n, notSeen } | null`; the view gets `mud: { from, to, slots, readings } | null` (counts and times only). The card (`kvk-debrief-card.tsx`) is unchanged and shows none of it.
- `app/(private)/w/[slug]/insights/debrief/page.tsx`: under each thanked member's kills, `mudLine` (`kvk-mud.ts`): "Fighting in the mud at N of M fight readings · Not seen K", "Fighting in the mud: no data", or with M = 0 "Fighting in the mud: no fight seen" (never "0 of 0"). A new card "Fighting in the mud" after Thanks: what the count means, then all 16 readings, "12:00 ST · fight — 6 in the mud · 9 with data", the fight readings marked by the word. With no row at all in the event, one line says there is no data; with rows but no fight, one line says no fight is seen.
- Copy: `lib/private/dictionary.insights-debrief.ts`, `debrief.mud.*` in EN, PT-BR and FR. "Fighting in the mud" stays in English in all three, as a game term. I wrote PT-BR and FR by hand; the workspace dictionaries do not go through the translate-copy skill, so no translate step needed telling.
- Merge of origin/dev with PR #936 (note 2026-11-29): the debrief's Map section is gone (#936); the conflicts in `kvk-debrief.ts` and the debrief page kept #936's removal and this branch's Fighting in the mud. Reuse, one source: `config/kvk-map.ts` exports `CASTLE` (500, 500), `CASTLE_ZONE` builds on it, and #936's `CASTLE_DEFAULT` in `lib/private/kvk-map.ts` is now `CASTLE`. A castle point saved by a workspace (`workspaces.castle_x`, `castle_y`) still replaces it on the desk map.
- Docs: D163 amendment 2026-11-29 (the owner's decision, the rule, the source, desk only, never sorted or scored, privacy). `docs/GLOSSARY.md`: "fighting in the mud".
- Tests: `lib/private/kvk-mud.test.ts` (first version 6 tests: distance at D and D+1 on both axes and the larger-of rule, each turret alone and the castle, newest row per reading, no rows versus not seen, the war's start and end edges, and on PGlite: another server's row counts, another alliance's reads and a read made before the war do not, a row without a place is not seen). `lib/private/kvk-debrief.test.ts`: one privacy test (counts on the view, no blocked key, none of the invented coordinates anywhere in the view, nothing on the card), and the existing expectations take the new `mud` field.

## Decisions
- "Beside their KvK kills" is the debrief's Thanks list. Only members who gained kills are named there (D75, issue 872), so a member in the mud with no kills gained is counted in the alliance rows but not named. I did not add a list of all members.
- The event window and M (owner's correction, 2026-11-29): a KvK event runs 12:00–16:00 ST (game fact). The window is `KVK_EVENT_MIN` = 240 minutes from the war time, never the End's `after_at`. M is the number of fight readings in it, from the data, so a reading where nobody is in the mud counts for no one. A member who has already left while others are still in the mud counts as not in the mud there (wording corrected after the review of PR #1017, 2026-11-29). Two earlier versions on this branch ended the war at `after_at` (17 readings on event 354) and then at a fixed 120 minutes; both are replaced. The prep time (10:00–12:00) is not counted.
- The members are the event's Start and End members of the own alliance (the recap's reads), so a member who left during the war still counts in the alliance rows.
- Player reads made from the event's start until 7 days after its end are searched (`READS_AFTER_MS`). A read holds 40 history rows; rows of the event roll out of later reads.
- `observed_at` is read as epoch seconds only, the measured format (D132). A row with a string or millisecond time is skipped in SQL. The squads parser accepts those too; none were measured.
- The point list keeps the castle, but at D = 30 it never changes the result: the turrets stand 9 tiles from it, so the castle's 30-tile square lies inside the turrets' squares. The test states this.

## Deviations
- None from the task. The amendment replaces D163 28f's "Nothing counts, filters, ranks or labels members by how near the castle they are" for this desk use only, as the owner's decision requires.

## Verified
- Built on origin/dev 62153f7e. Code commit 322bd893.
- `pnpm vitest related --run` on the changed files: 131 files, 797 tests passed.
- Deliberate breaks, one per rule, each restored and checked by hash; all 13 were caught: `<=` to `<` at D; the sum of |dx| and |dy| instead of the larger; the west turret dropped; the castle moved; the oldest row of a reading wins; a row at the war's end counted; a row at its start dropped; no data turned into 0; only the home server's rows; any alliance's reads; a place added to the view; the line added to the card. The first run missed the dropped turret, because the test looped over the constant itself; the test now lists the owner's points itself.
- Page: a production build with the e2e seed plus invented history rows for the desk alliance's newest KvK, at 360 px, EN, light and dark. The e2e privacy guards (no private field or sentinel in any answer) passed on both runs. Screenshots are kept outside the repo.
- War window fix and merge (note 2026-11-29): one more break, ending the war at `after_at` again, fails the view test. After merging origin/dev with #936, `pnpm vitest related --run` passed (138 files, 915 tests). The page check was rerun on the merge commit with the seeded event's End moved to 4h15 after its war time and history rows after the war. The page still showed 8 readings, 12:00–13:45 ST, and the proof SQL (orchestrator's copy, with this seed's event and alliance) gave the same counts on all 8.
- Fight readings (note 2026-11-29): 5 more breaks, one per new rule, all caught: the event at 120 minutes, M as every reading, a fight needing two members, members counted at every reading, and "0 of 0" shown. New tests: a 30-minute fight (M = 2, a member who left after it has N 2 of 2), a 2-hour fight (M = 8), a reading after the fight with one member still in the mud (it becomes a fight reading), M = 0, and the member line's words. Page and proof check on commit ccdda6bc: a production build with the e2e seed, the event's End moved to 4h15 after its war time, members in the mud for the first 6 readings and away after. The page showed 16 rows with the first 6 marked as fight readings, M = 6, members at 3 or 4 of 6, and "no data" for members with no row; the e2e privacy guards passed in light and dark. The proof SQL, with this seed's event and alliance, gave the same 16 rows and M = 6.
- `pnpm check` on the final commit: in the orchestrator report.

## Open issues
- Two history rows of one member with the same `observed_at` and different places (from two reads) are both kept; the first one read wins the reading. Not seen in data; not handled further.

## Next
- Check on production that the module gives M = 9 on event 354, as the proof SQL does (orchestrator).
- Confirm `MUD_TILES` from the 2026-12-12 KvK's data: rerun the proof SQL (orchestrator's copy) with other distances and compare.
- Phase 2 of #1005 (public map of all alliances) after the 2026-12-12 KvK, with its own D163 amendment.
- Designer persona check of the two debrief lines at 360 px (EN, PT-BR, FR).

What was missing from the task prompt? The KvK event's length (12:00–16:00 ST) and that M should count only the readings where a fight is seen. The owner gave both on 2026-11-29, after two earlier window rules; also whether members with no kills gained are listed (I kept the Thanks list only).

https://github.com/daniro-san/LAPTracker/pull/1017
