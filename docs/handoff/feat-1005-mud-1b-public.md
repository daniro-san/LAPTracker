# feat/1005-mud-1b-public: Fighting in the mud, phase 1b and the public part behind a flag

Part of #1005. Built on #1017 (phase 1). Date: 2026-11-30.

## Built

- **Shared rule** (`lib/kvk-mud.ts`): `inTheMud` moved here from `lib/private/kvk-mud.ts` (still re-exported there). `inTheMudSql` is the same rule as an SQL condition, built from the same `CASTLE_ZONE` and `MUD_TILES`. A test checks that both give the same answer on a grid around the zone. `MUD_SLOT_MIN` and `MUD_SLOT_MS` moved here too.
- **Kills per step** (`lib/queries/kills-steps.ts`, `stepGainers`): D173's reader and rules on each pair of consecutive samples 15 minutes apart. It returns, per alliance read at both samples, the uids with a known gain above 0 (status `counted`, never a fall or an unknown). An alliance not read at one of the two samples is left out, so its step is not known. `withMembers` and `inOneState` are now exported from `lib/queries/kills.ts`.
- **Desk, phase 1b** (`lib/private/kvk-mud.ts`):
  - Each reading has `outside` (newest history row outside the mud, and kills gained in the step) and `unknownPlace` (kills gained, no history row in that slot). Both are null when the step's kills are not known.
  - The KvK debrief card shows them on each reading row, with one explaining line, in EN, PT-BR and FR.
  - `mudPlacesAt` and `mudPlacesOf` give the desk map's places at a sample that is a fight reading. They use the newest history row per member in that 15-minute slot, grouped by the row's `sid`. Home is `sid === player_reads.home_sid`: home first, then other servers, then unknown last.
  - `KvkMudPlaces` draws one plot per server, with the mud square and the castle, under the map card. It also shows the rows' first and last time and the note that places can repeat and don't show kills. `kvkMapView` returns `mud`.
- **Public** (`lib/queries/kvk-mud.ts`, `publicKvkMud`; `app/_ui/KvkMud.tsx`):
  - It shows per alliance, from sample places only (`member_x`, `member_y`). It appears only once the event's End (not between windows) is complete or partial, and only for a public event that is not manual.
  - It reads only when the `kvk-mud` flag is on, and only for a KvK that is not an Origin of Chaos.
  - Each fight reading is one block that can be opened and closed. Alliances appear in the ledger's order: "TAG · N in the mud · N fighting outside · fight readings M".
  - When the samples hold no place at all, it says "There is no place data for this KvK: its readings did not store places."
  - Its public cache entry is `kvk-mud` [eventId], with tags, times and counts only.
- **KvK test** moved from `lib/private/kvk-map.ts` to `lib/calendar-time.ts` (`isKvkEvent`), so the map and the public section use one rule.
- **Flag** `kvk-mud` was added to `FLAGS` (`lib/flags.ts`).
- **Copy:** `kvkMud.*` in `lib/copy.ts`, translated into all 17 languages with translate-copy (Haiku translators) and stamped. "Fighting in the mud" stays English everywhere.
- **Docs:**
  - D163 amendments 2026-11-29b (desk 1b) and 2026-11-29c (public per-alliance counts, behind the flag).
  - D91 amendment for `kvk-mud`.
  - GLOSSARY row; ARCHITECTURE KvK row.
  - `lib/queries/visibility.ts` names the new sample readers.
  - `lib/queries/kills-rows.ts` header.
  - A dated note in `docs/handoff/feat-931-live-event-pages.md` under "PR D".

## Decisions

- **The D173 switch decides the kills counts.** #945 added `D173_FIGURES_ON` (`lib/kills-switch.ts`, false): nothing reads `lib/queries/kills.ts` for a page until the D173 production check passes. Both `kvkMudView` and `publicKvkMud` read `stepGainers` only while the switch is on. Until then, "fighting outside" and "fighting, place unknown" say the step's kills are not known, never 0, and only the mud is counted. The switch's release lights them together with the other D173 pages.
- **A reading's step** runs from its sample to the next sample 15 minutes later, in the same window. Start and End are not used as steps: they have no slot. A missing sample makes the steps around it unknown.
- **Public places in SQL only:** no x or y leaves the database on the public path. Uids stay inside the module to meet the kills step.
- **"Fight readings M"** is per alliance: samples with at least one of its members in the mud. A block is shown for a sample where any alliance had someone in the mud. Every alliance with a usable row there is listed.
- **Desk map dots** have no names, colours or sort. Only the counts per server are text.

## Deviations

- The issue says "D173 rules" without a switch. Since #945, dev holds D173 behind `D173_FIGURES_ON`, so the kills-based counts stay "not known" until that switch is on (see Decisions). Changing this means removing `D173_FIGURES_ON &&` in two places, which would break the switch's promise.
- `lib/queries/kills-callers.test.ts` no longer exists (#945 deleted it), so the new import needed no allow-list.

## Verified

- `pnpm vitest related --run` on the changed files, then `pnpm check` on the final commit. Results are in the final report.
- New tests:
  - `lib/private/kvk-mud.test.ts`: each desk category at its edges; a place with no kills; kills with no place; a step not known; counts only in the debrief view; places by server, with home first; no fight means no places; and `mudPlacesAt` on PGlite with `home_sid`.
  - `lib/queries/kvk-mud.test.ts`: the public counts from samples; a fall, no gain and an unknown never count as fighting; an alliance not read at the next sample is not known; the switch off; the End not finished; no places; the answer holds no uid, name or place; and the SQL rule equals the TS rule.
- 11 deliberate breaks, one per new rule. All were caught, and each file was restored with its hash checked.
- 360 px EN screenshots, light and dark, of the desk map section and the public section with `LOCAL_FLAGS=kvk-mud` on a local e2e build. The data is invented.

## Open issues

- With the switch off, the shots and the live desk show "kills in this step not known" on every row. The mud counts are real.
- The desk part has no flag. It shows as soon as this merges, like #1017.
- The proof SQL for D173 gains uses the ordinary case only (same alliance, both values known, later higher). A uid with a conflict could count there and not in the module.

## Next

- After the 2026-12-12 End, run the counts-only check that sample places change during the fight. If they do, the owner creates and turns on `kvk-mud` (PostHog 741657).
- Turning `D173_FIGURES_ON` on lights the fighting counts on both pages.
- Confirm `MUD_TILES` = 30 with the 2026-12-12 data (from #1017).

What was missing from the task prompt? That dev's D173 switch (#945) keeps `lib/kills.ts` figures off every page until the production check passes, and whether these counts should wait for it.

https://github.com/daniro-san/LAPTracker/pull/1020
