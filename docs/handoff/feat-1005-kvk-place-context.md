# feat/1005-kvk-place-context: where each thanked member's city stood, on the KvK debrief

Issue #1005 (place context beside kills). Desk only, own alliance only.

## Built
- Under each thanked member's "Fighting in the mud at N of M fight readings · Not seen K" line on the desk KvK debrief, a new line: "City stood, by fight reading: near the north turret 3 · outside the mud 1". The areas are listed in a fixed order: by the castle wall, near the north, east, south or west turret, in the mud away from the castle, outside the mud. An area with 0 is left out. A member with no place seen has no line.
- One note at the end of the Thanks list states the rule. It says that turret and wall places are inside the mud, that north is at the top of the game's diamond, and that the line shows where a city stood, not what anyone attacked.
- `NEAR_TILES = 5` in `config/kvk-map.ts`.
- `tilesFrom` in `lib/kvk-mud.ts`: the distance to any square. `tilesFromMud` now uses it.
- `cityPlace`, `CITY_PLACES` and `placeLine` in `lib/private/kvk-mud.ts`. `kvkMudOf` counts each member's places at the fight readings only (`MudLine.places`). These reuse the same history rows and fight readings as the mud counts, with no new query.
- `map-plan-rules.ts` now exports `CASTLE_SQUARE` (renamed from `CASTLE`) and `SPOT`, so the castle square and turret size are not copied again.
- Copy in EN, PT-BR, FR and RU. The desk stamps were refreshed (`pnpm i18n:stamp`).
- D163 amendment 2026-12-01c. GLOSSARY row "where the city stood".

## Decisions
- Panel (war lead, game designer, adversarial), before building:
  - Near is within 5 tiles (the larger of X and Y distance) of a turret's 3 × 3 footprint. Otherwise, "by the castle wall" is within 5 tiles of the castle's 21 × 21 square.
  - The turret footprints are 15 free tiles apart, so a city can never be near two turrets. A band along the middle of each side stays "wall".
  - 3 would leave almost every line as "in the mud"; 7 or 10 removes the wall band or allows ties.
  - The panel renamed "near the castle" to "by the castle wall" so it does not read as "attacked the castle".
- The game's turret names (south, west, north, east, from `CASTLE_ZONE`) are used instead of NE/SW, because the game shows the map as a diamond.
- The place line is separate from the mud line. "Not seen" stays on the mud line only.

## Deviations
- None from the task. The panel's should-fix items were applied after the first review: a shorter prefix, a note saying wall and turret places are in the mud, and the note set apart by a rule line.

## Verified
- `pnpm vitest related --run` on the changed files ran twice. The first run had 1 failure: an old `kvk-debrief.test.ts` expectation without `places`, now updated. The kvk-mud, kvk-debrief and dictionary files were rerun afterwards: 51/51 passed.
- `pnpm check`:
  - First run: exit 1. `lib/copy.test.ts` hit a 10 s timeout under machine load average about 26. The file passes alone (27/27).
  - Second run: exit 0, 3753 tests passed, i18n up to date.
- e2e `desk-insights.spec.ts` + `isolation.spec.ts`, through heavy.sh with a fresh build and a private Postgres: exit 0, 55 passed.
- New tests (one per behaviour): in `lib/private/kvk-mud-place.test.ts`, the 5-tile edges for each turret, the wall and the mud, places counted at fight readings only, and the fixed order with no line when nothing is seen. In `kvk-mud.test.ts`, an isolation test on PGlite: another alliance's member, and our member's row from another alliance, never give a place line.
- Deliberate breaks, each restored with the file hash checked (`815915cfcb4a` and `cb1e4b991259`):
  - NEAR_TILES set to 6: the edges test failed.
  - Places counted at every reading: the fight-only test failed.
  - Places sorted by count: the order test failed.
  - The SQL union_id filter removed: the new isolation test and 3 older ones failed.
- 360 px shots, light and dark, with invented history rows from a throwaway spec (deleted, never committed): `wt/_shots/1005/thanks-360-{light,dark}.png` and `page-top-360-{light,dark}.png`.
- Panel review of the shots: APPROVED, with no must-fix items.

## Open issues
- The castle square is now derived in one place for lib (`CASTLE_SQUARE`). It is still copied in `app/(private)/_ui/MapPlanPieces.tsx` (`CASTLE_REACH`) and `kvk-map-true-scale.ts` (`CASTLE_HALF`). Follow-up: merge them.
- The panel suggested collapsing the place line behind a tap for rosters of 30 or more. Not built.

## Next
- Follow-up: merge the castle-square copies (see Open issues).
- Follow-up, if officers ask: put the place line behind a tap for long Thanks lists.

What was missing from the task prompt: the turret names. The prompt said "turret NE", but the config and the game use south, west, north and east.

PR: (added by the orchestrator)
