# feat/1029-war-room-png: the war room's city plan as a PNG (D187 PR 5, issue 1029)

## Built

- "Save the city plan as a picture" on the room page, under the list of planned cities, shown when a city is planned (`app/(private)/_ui/WarRoomPng.tsx`, rendered by `WarRoomCities.tsx`). It sits in `data-write`, like the plan's Export PNG, so a read-only seat sees no button. It saves `war-room-<id>-cities.png` in the browser; nothing is sent anywhere.
- `app/(private)/_ui/war-room-png-data.ts`: `roomPngOf(room, t, language)` builds the picture's input on the server from `RoomView` only: the title with the accepted alliances' tags, each planned city (X, Y, tags, map label "[TAG] · Lv6", the list's two lines) and the words. The map read (`warRoomMap`: centres, sizes, own members) is never an input.
- `app/(private)/_ui/war-room-png.ts` and `war-room-png-map.ts`: the picture, 1080 px wide.
  - Head: title, "{date}, {time} ST" (made at the tap on the server's clock), "Planned, not held: …" in bold, what X, Y names, a double rule.
  - Map: the planned cities and the castle with room for the tags (at least 120 tiles across), double-ruled frame, X and Y every 50 on ruled bands, a faint grid with crosses, hatching, the mud's square with its word, the castle and turrets, the 86 cities with the planner's engraving (unplanned at half strength), dashed frames on planned cities (seal red when contested), tags at 30 px placed with the map's tag rule (`labelsOf`), and a "Planned, not held" stamp in the corner.
  - Under it: a legend (planned, contested, a city no alliance plans), the planned cities in words in two columns, contested first with a seal bar, and a footer with the title, date and "Planned, not held".
  - One tag colour for every alliance (no plum "own" tag): the picture is the pact's record.
- One source after /pr-review of PR 1261: the city engraving's choice by size and its fit are `cityArtAt` (`MapPlanPieces.tsx`), used by the planner's sheet and the PNG; the box round the castle that tags keep out of is `castleKeepSide` (`kvk-map-true-scale.ts`), used by the desk maps' tags (`kvk-map-others.ts`, same value as before) and the PNG. The PNG's tag placement is the pure `tagsOf`; it had passed half the castle's width as that box (fixed).
- Reuse of the plan PNG pipeline (D176): exported `canvasOf`, new `savePng` (the plan's export uses it too), `engrave`, `drawBands` (now takes X and Y lists), `drawHatch`, `INSET`/`BAND_L`/`BAND_T`, and `lookOf` gains `seal`. The planner's city constants (`UNLIT`, `ART_PX`, `FULL_PX`, `ART_TILES`) are exported from `MapPlanPieces.tsx`. No new dependency, no migration.
- Words: 10 `warRoom.png.*` keys in `lib/private/dictionary.war-room.ts`; pt-BR, fr and ru by the translate-copy flow, stamped. The PNG reuses `warRoom.cities.*`, `warRoom.map.legend.city` and `insights.map.mud.label`.
- Tests: `app/(private)/_ui/war-room-png.test.ts`, 4 tests (privacy, wording, Discord shape, no tag over the castle). The recording canvas moved to `app/(private)/_ui/png.test-helpers.ts`, shared with `map-plan-png.test.ts`. e2e `e2e/desk-war-room.spec.ts` saves the PNG after the pick and checks the file name and the PNG signature.

## Decisions

- PR 4 (drawn areas) is held by the orchestrator; the PNG ships without areas or staging. Recorded in D187 amendment 2026-12-05e.
- The level is in each map tag ("[TAG] · Lv6"), because a war lead decides by level (designer and allied war lead).
- "Planned, not held" appears three times (head, map stamp, footer) so a cropped or forwarded picture still says it.
- The seal colour is read from `var(--seal)`: `--color-seal` is a Tailwind `@theme inline` name and does not resolve on a probe element, so the first picture drew contested in ink.

## Deviations

- D187's PR 5 test "unshown staging is left out" is not written: there is no staging without PR 4.
- Not taken from the reviews, with reasons in the D187 amendment: a list grouped by alliance with counts (D187 decision 6, D75) and the Lv1 flag in the picture (flags are the viewer's own only).

## Verified

- `war-room-png.test.ts`: each rule proven by a deliberate break, run (failed), restored, sha256 checked (log in `wt/_notes/war5-breaks.log`): the input's keys (alliance objects added), a bare number drawn (a centre's X), the head sentence dropped, the footer stamp dropped, tags at 24 px; after /pr-review, the castle's keep-out box at half width.
- `pnpm vitest related --run` on the changed source files: 177 files, 1273 tests passed.
- e2e `desk-war-room` (phone project, fresh build, local Postgres 18): passed, with the download.
- Shots in `wt/_shots/war5/`: `png-light.png`, `png-dark.png` (1080 × 1938), `room-*` and `cities-*` at 360 and 1280, light and dark, from the e2e seed with two alliances and a contested Lv6 city. The shots spec's guard reported two unreadable RSC prefetch answers after switching sessions; no field leak, and the spec is not committed.
- Reviews: designer, game artist, allied war lead, adversarial privacy, then a confirmation pass (all four must-fixes PASS, no new must-fix). Privacy found no must-fix; its should-fix (the test passed any bare number) is applied.
- `pnpm check` on the final code: passed (Vitest 606 files, 4157 tests passed, 27 skipped; drift check clean; i18n up to date in 17 public and 3 desk languages).
- After the /pr-review fixes: `pnpm vitest related --run` on the changed sources, 12 files, 123 tests passed; the PNG re-rendered (`wt/_shots/war5/png-light.png`), unchanged to the eye; `pnpm check` passed (606 files, 4158 tests, 27 skipped; i18n up to date).

## Open issues

- The contested tag can touch the mud's square (the mud box is not an obstacle for tags, only its word).
- In dark mode, unplanned cities are faint at phone size; the legend's swatch for them is an empty square, not a faded city.
- An alliance with no tag is named by its name, or `#<union id>`, in the picture (`allianceText`); allowed, but odd in a Discord post.
- The read-only seat's button is hidden by CSS only, as the plan's Export PNG; the picture holds only what the page already shows.

## Next

- Test coverage not written (/pr-review): `frameOf` at the grid's edges (planned cities near X or Y 1 or 1000, a span over 1000 tiles after widening, one city by the castle at the 120-tile floor), and `drawTags`/`tagsOf` with crowded cities (a tag with no free spot, three or more alliances' "+N", tags kept off the mud's word and the stamp).

- PR 4 (drawn areas) if real use asks for it; then the PNG adds areas and the staging test, and the hint's "no alliance's area" copy and D187 decision 7 must be checked again.
- Game artist ideas not applied: a paper halo behind the castle and the castle's marks on the bands, the barred neatline of the room map, a serif title, a stamped tag bottom rule.
- The tag-free "PNG exported" event of D187's "measure after release".

Docs corrected under "Docs stay true": D187 (amendment 2026-12-05e).

What was missing from the task prompt? Whether the exporter's own tags should stand out as on its page; I drew every alliance alike, since the picture is posted to the whole pact.

PR: (added by the orchestrator)
