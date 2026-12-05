# feat/1029-war-room-map: the war room's map (D187 PR 2, issue 1029)

## Built

- `mapClusters` (`lib/repo/map-clusters.ts`) takes the set of alliances to read: `{ not: own }` for the desk (the same statement as before; all three desk callers switched) or `{ in: accepted }` for a room. There is one query. Centres are averaged in the database and never stored.
- `MapCluster` now carries the alliance's `unionId`, and the room's area rows are matched to centres by it, never by tag. Before this, a missing, changed or shared tag showed "No area" or another alliance's row (privacy review; orchestrator asked to fix before the PR). The desk's payloads are unchanged: every desk path turns centres into the scene's label, tag, count and place (`clustersOf`) before anything reaches the client.
- `acceptedRoom` (`lib/private/war-room.ts`): the one access check for any read of one room, now used by `warRoomView` and the map.
- `warRoomMap` (`lib/private/war-room-map.ts`): each accepted alliance's centre and size, the viewer's own included. The viewer's own members (`nowMembers`) are read only when asked, always for `access`'s alliance, and only their newest place (no trail).
- The room page (`app/(private)/w/[slug]/war-room/[room]/page.tsx`): "The room's map" comes first. A state line ("Our members are hidden on this map.") and a "Show our members" / "Hide our members" link (`?members=1`, off at first, read on the server). Then the desk's true-scale engraved map (`NowMapBody`, with no trail range), and right under it one row per accepted alliance: its tag (with "your alliance" for the viewer's own) and "Last known area: X, Y · n members", or "No area". One line says when the tracker data is from. Everything is inside the page's `ph-no-capture`.
- The shared map takes three optional hooks that the desk does not set:
  - the scene's `room` flag: it draws the 86 cities with the planner's art (`CityLayer`), and hides "In this view: 0 members" while no member is shown;
  - `MapModel.marks`: the room's own legend rows, including a new city swatch;
  - `MapShown`/`NowMapBody` `under`: lines right under the map.
- The room's model (`app/(private)/_ui/war-room-map-data.ts`) is built on the Now view's model, with the room's note, legend and words ("an alliance of this room", "Alliances in view").
- Words in four languages (`lib/private/dictionary.war-room.ts`, 15 `warRoom.map.*` keys), written by me and stamped.
- Moved without changes, for the file-length limit and one source:
  - the hatch patterns to `app/(private)/_ui/kvk-map-hatches.tsx`;
  - the legend swatches to `app/(private)/_ui/KvkMapSwatches.tsx`.

## Decisions

- The toggle is a server-side address parameter, not client state. With it off, the server does not read the own members at all, so nothing is sent.
- Each own member has their newest place only, with no trail or range: D163's amendment for the room says it has no history.
- The cities are drawn in the room, because D187's PR 2 scope names "86 cities at true scale". The task prompt did not mention them.
- The labels have one tracker time for all alliances, not a time on each centre. The reason is in D187 amendment 2026-12-05c.

## Deviations

- D187's label "Last known area of [TAG] · tracker data from {date}, {time} ST" is a row per alliance ("[TAG]" / "Last known area: X, Y · n members") plus one shared time line. A time per alliance would change `mapClusters`' output for the desk, which the task forbids. This is recorded in D187 amendment 2026-12-05c, with a note on D163.
- The screenshots are at 360, 640 and 1280 (the task), not 390 (D187's plan).

## Verified

- `pnpm vitest related --run` on every changed source file: 184 files, 1325 tests passed.
- There are four new tests in `lib/private/war-room.test.ts`. Each was proven by a deliberate break, run, and then restored, with the file's hash checked:
  - the desk's centres unchanged (break: the desk reads its own alliance too): failed;
  - the room shows each accepted alliance with the own one included, and an invited alliance gets null (break: the own alliance left out): failed;
  - no member of another alliance, even with the own members shown (break: members read for another alliance): failed;
  - own members only when asked, never another's (break: always read): failed.
- `app/(private)/_ui/war-room-map-data.test.ts`: two alliances with the same tag get their own rows. With the break of matching by tag it failed; restored, hash checked.
- e2e `e2e/desk-war-room.spec.ts` (phone project, local Postgres 18, password auth) passed. On Moss Hollow's view it checks:
  - both alliances' area rows;
  - "hidden" by default, with no own member name in the HTML;
  - after "Show our members", own names present and Lantern Keep's absent;
  - the leak guard over every answer.
- The leak guard (`e2e/fixtures/test.ts`) learned the room's rules. On war room pages only, it allows each accepted alliance's exact centre (JSON and the printed row), the own side's x/y with `?members=1`, and SVG path data (the castle and city engravings). The x/y checks still run on the full body.
- Screenshots are in `wt/_shots/war2/`: 360, 640 and 1280, light and dark, members off and on. They use the e2e seed, with invented on-map places and a third seeded filler alliance added in my local database only.
- The review gate covered the designer, game designer, game artist, user (allied war lead) and adversarial privacy. Every must-fix is applied:
  - the own alliance was called "another alliance" (legend, "Other alliances in view");
  - the legend listed marks the room never draws, and had no city row;
  - "In this view: 0 members" showed with members off;
  - the area rows were moved right under the map and styled as rows, and the toggle states which mode is on;
  - the duplicate "Places from X to X" line is gone;
  - privacy's should-fix: the SVG stripping now applies to room pages only.
- `pnpm check` passed on the final commit.

## Open issues

These are review items not applied, for follow-up:

- **The alliance centre mark is the weakest mark on the room's sheet,** below the city squares (game artist, designer). Making it heavier changes the shared `Other` mark, the desk's too. The artist wants a stronger centre with the cities unchanged; the designer also suggests lighter cities.
- **"LNK · 11" can end against a city square,** which leaves a stray edge (designer, game artist, game designer).
- **With members shown at 360, the own members' group ring covers the own centre and its label** (artist, user).
- **Nice to have:**
  - each area row's distance from the mud (game designer);
  - a time per alliance (user);
  - a mark that reads less like a reticle (game designer);
  - lighter grid ticks (artist).
- The 24 h window for a demoted officer (D71) also covers the room's own-member places. This was already recorded in D187's follow-ups.
- The e2e guard's room centre removal assumes the two seeded alliances sort LNK before MSH. Other orders would raise a false alarm, never hide a leak.

## Next

- PR 3 (city split): build on the room's `CityLayer` and legend row.
- Decide the centre mark's weight for the room (follow-up above).
- `warRoomMapModel` coverage: only the same-tag rule has a unit test. The room's legend rows (areas, cities, members' rows only while shown), its words ("an alliance of this room", "Alliances in view") and the scene's `room` flag are covered only by the e2e flow and the screenshots (/pr-review comment).
- The own-members read: with "Show our members" on, `nowMembers` reads 14 days of the members' tracker history, and the room keeps only each member's newest place. A read of the newest row per member would cost less (/pr-review comment).

What was missing from the task prompt? It did not say whether D187's "86 cities on the planner's sheet" belong in PR 2; I built them, as D187's plan lists them.

Docs corrected under "Docs stay true": D187 (amendment 2026-12-05c), D163 (dated note).

PR: (added by the orchestrator)
