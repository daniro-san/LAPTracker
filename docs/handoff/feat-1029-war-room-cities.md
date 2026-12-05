# feat/1029-war-room-cities: the war room's city split (D187 PR 3, issue 1029)

## Built

- Table `war_room_city_picks` (`lib/schema-war-room.ts`, migration `drizzle/0117_war_room_city_picks.sql`; 0116 stays reserved). Columns: room_id, union_id, city_x, city_y. Primary key (room, alliance, city). Composite foreign key to `war_room_alliances (room_id, union_id)` on delete cascade, so an alliance's picks go when it leaves, is removed or its workspace is deleted.
- The columns are `city_x`/`city_y`, not `x`/`y`: the workspace download drops every column named x or y (NEVER set). The table is in `WORKSPACE_TABLES` (scope "union", file `war-room-city-picks`).
- `lib/repo/war-room-picks.ts`: `picksIn` and `setPick`. `setPick` locks the room row, accepts only an "accepted" alliance (else "not_found"), inserts or deletes the alliance's own pick, and marks the room's last change only when a row really changed. `lock`, `stateOf` and `changed` are now exported from `lib/repo/war-rooms.ts`.
- `lib/private/war-room-cities.ts`: `citySplit` (each planned city with its alliances, contested when more than one, contested first, then City List order) and `cityFlags` (over the limit of 6, no Lv1 city, cities in regions with no measured border between them). Flags are for the viewer's own alliance only and never block a pick.
- `config/kvk-cities.ts`: `CITY_LIMIT = 6`, `FIRST_CITY_LEVEL = 1`, and `MEASURED_REGIONS` / `MEASURED_BORDERS` (the four regions whose corners issue 1029 traced: Sky, Nightfall, Lionheart, Chaos). The border rule runs only between two measured regions.
- `lib/private/war-room.ts`: write action `{ action: "pick", room, x, y, on }`; a tile that is not a city is "invalid". `RoomView` gains `cities` and `flags`. `warRoomWrite` was split (`startOrInvite`, `answerOf`) for the complexity limit.
- Room page: a new section "City split" (`app/(private)/_ui/WarRoomCities.tsx`) under the map. It shows the own flags, a line asking the alliances to talk when a city is contested, one row per planned city ("Planned for [TAG]", contested rows with a seal bar), "Take off our plan" with a confirm step, and a city picker grouped by level (`WarRoomCityPick` in `WarRoomActions.tsx`). Buttons carry `data-write`, so a read-only seat sees none. Rows sit side by side from 640 px. All inside `ph-no-capture`.
- Map (`app/(private)/_ui/RoomCityLayer.tsx`): planned cities in a dashed frame (seal red when contested), unplanned cities drawn at half opacity, tags in square cartouches (own: plum outline; ally: ink; contested: solid seal chip with every tag). Tags pick the first side clear of other tags, the castle and the area labels. The map's Fit includes planned cities. The legend adds "Planned city" and "Contested city" rows when they exist. The SVG is aria-hidden; the list says the same as text.
- Centre mark weight (room only): the alliance area mark is heavier on the room's sheet (`Other heavy`) and unplanned cities are lighter. The desk's maps are unchanged.
- Words: `warRoom.cities.*`, two legend keys, changed `warRoom.kept` and `warRoom.map.legend.city`, `data.file.war-room-city-picks`; pt-BR, fr and ru by the translate-copy flow, stamped; ru and fr glossaries got rows.
- Tests: `lib/private/war-room-cities.test.ts` (9 tests) with shared helpers in `lib/private/war-room.test-helpers.ts` (`war-room.test.ts` now uses them). The seed has one pick (421, 485); the data-export test checks the new file's header and row. e2e `e2e/desk-war-room.spec.ts` picks Lv6 X 421, Y 485 and sees it in the list and as the own tag on the map.

## Decisions

- Picks are always "planned", never "held"; no ranking, no order between alliances.
- Contested is the D187 word, with the seal red. A line under the flags asks the alliances to agree in their channel. No automatic consequence (D75).
- Lv1 flag wording is conditional ("no Lv1 city yet, if you start from one"), because the start rule is not certain for every season.
- The border flag names regions ("in regions with no measured border between them") rather than claiming the cities are unreachable.
- No feature flag: the war room is already behind its own flag.
- Recorded in D187 amendment 2026-12-05d.

## Deviations

- None from D187's PR 3 scope. The column names `city_x`/`city_y` differ from the plan's x/y for the download rule above.

## Verified

- Every rule test was proven by a deliberate break, run (failed), then restored with the file's sha256 checked: own-only pick, contested, over the limit, no Lv1, apart, flags never block, leave removes picks (foreign key removed), pick is the last change (30-day purge), non-member and invited alliance refused.
- `pnpm vitest related --run` on the changed source files: 604 files, 4150 tests passed.
- e2e `desk-war-room` (phone project, fresh build, local Postgres 18) passed after the last fixes.
- `pnpm check` passed on the final code commit (drizzle-kit check clean, i18n up to date in 17 public and 3 desk languages).
- Screenshots in `wt/_shots/war3/` (cities-*, room-*, map-*): 360, 640 and 1280, light and dark, from the e2e seed with invented on-map places in my local database only.
- Review gate: designer, game designer, game artist, user (allied war lead), adversarial; then a confirmation pass, all 7 items PASS.
  - Applied: download dropped x/y (adversarial must-fix), region wording, contested first, conditional Lv1, square cartouche tags with a stronger own outline, solid seal chip for contested, Fit holds planned cities, legend text, 640+ row layout, tags keep off the castle at 360.

## Open issues

- The user persona wanted a neutral (not red) contested colour and a softer word. Kept D187's "contested" and the seal red for game feel, with the talk line. Owner may decide otherwise.
- `pnpm vitest related` with the `.tsx` paths under `app/(private)` reported "No affected test files"; the run above passed the `.ts` sources in that folder.

## Next

- Tap a city on the map to pick it (game designer).
- City names, if the game's own names can be sourced (game designer).
- A connected-group check for the border flag, instead of pairwise borders (game designer).
- Centre label brackets and weight in the shared labels; a wax-dot for contested; refined faded-city art (game artist).
- Undo after "Take off our plan" instead of the confirm step.
- ru and fr dictionaries have older strings without non-breaking spaces (pre-existing).

Docs corrected: D187 amendment 2026-12-05d, docs/ARCHITECTURE.md (war room row), docs/GLOSSARY.md (city split, war_room_city_picks).

What was missing from the task prompt? Which regions have measured borders; I used the four whose corners issue 1029 traced.

PR: (added by the orchestrator)
