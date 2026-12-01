# feat/1076-planner-placement: the map planner follows the game's placement rules

Closes #1076. Built on 2026-11-30 from `origin/dev` at 8d08ea15, after the A2 approved design (#1083). Behind `map-planner`; no new flag.

## Built
- **One rule, `canPlace`** (`lib/private/map-plan-rules.ts`), used by the editor and the save route. It answers why the game refuses a spot, or null. A spot's whole 3 × 3 footprint must be:
  - on the 1–1000 grid (`off`);
  - off the castle's square with its turrets, tiles 490–510 on both axes, derived from `CASTLE_ZONE` (`castle`);
  - off every 13 × 13 city (`city`);
  - off every other spot (`spot`). Touching is allowed; one shared tile is not.

  The mud is allowed. `blockedSpots` gives each spot's reason. The route's input check refuses a save where any spot has one (400 `bad_request`, as overlaps were before), replacing the old `overlapping` check.
- **The 86 cities** in `config/kvk-cities.ts` (`CITIES`, `CITY_TILES = 13`): level and coordinate from the City List CSV on #1029, with a source comment. Holders are left out, because they change and #1029 says never to store them as a fact.
- **Editing steps** (`map-plan-edit.ts`):
  - A tap, nudge or typed X/Y that the game refuses changes nothing. It sets a `ghost`, the red footprint with its reason, and a notice.
  - Picking a spot, then a tile, works as in a tactics game. With a spot selected, the first tap on empty ground aims the move: the footprint shows green, with "Tap again to move it here" and a dashed path from the spot. A second tap on the same tile makes the move. A tap on the selected spot puts it down (deselects it).
  - Nudges stop at a blocked edge.
  - "Add a spot next to it" (`nextTo`) takes the nearest tile the game allows: by tile rings, then straight distance; to the right, then lower, on a tie.
  - A saved plan with blocked spots opens with them marked: red hatch on the map, the reason in the list and in the spot's card, and "N spots break the game's placement rules (marked in red). Move them, then save." Save stays disabled until they are moved. A blocked spot may move anywhere, so it can leave a city one tile at a time.
  - Spots carry client-side `keys`, so a moved spot glides and only a new one is set down.
- **The war table** (`MapPlanPieces.tsx`, over A2's engraved frame):
  - The cities are engraved 13 × 13 squares: crosshatched, with a double wall, a keep that grows with the city, and level pips. They are never smaller than 5 px, so the sheet shows where they are at every zoom.
  - While a spot is placed or moved, the cities and the castle's square light up red (dashed seal border, light seal wash). The board shows its no-go squares before the officer taps.
  - Spots are pieces. Kept spots are roofed in plum, free ones dashed, blocked ones hatched red. A new piece is stamped down (scale 1.6 → 1). A moved piece glides for 280 ms. The selected piece is lifted off the table, with a shadow under it and A2's corners.
  - A refused footprint shakes once, with a boxed tag giving the reason.
  - With a mouse, the footprint under the pointer previews green or red before the click, and the cursor turns to "not allowed" over a blocked tile. This is hover as a bonus: a tap shows the same, so nothing is hover-only.
  - Fit and following a spot picked in the list now glide (A2's `jump`) instead of jumping.
  - All motion stops under reduced motion (`.plan-*` in `app/globals.css`).
- **Fit frames the mud too** (`MUD_CORNERS` in `MapPlanEditor.tsx`). An empty plan used to open at the closest zoom on the castle, where every tap is now refused. It now opens on the castle and the mud.
- **Copy** in EN, PT-BR, FR and RU through the translate-copy flow (three Haiku translators, each pinned to this worktree, then `i18n:stamp`): `mapPlan.rules`, `mapPlan.why.*` (tags), `mapPlan.notAllowed.*` (status line), `mapPlan.moveHere`, `mapPlan.noRoom`, `mapPlan.fix.one/other`, and the new `mapPlan.addHint`. `mapPlan.overlap` is removed. I changed the translators' "mud" wording to "Mud", the label the plot shows in every language.
- **Tests:**
  - `lib/private/map-plan-rules.test.ts` (new): one per rule, at the edges. Touching is allowed side by side and corner to corner, and one tile of overlap is not. The castle at 488/489 and 511/512. Every city's centre; Sky Fortress at 428/429 and 477/478. The grid at 1/2 and 999/1000. The mud allowed. `blockedSpots` on a saved plan.
  - `map-plan-edit.test.ts`: a refused tap; a nudge stopping at the castle; a blocked saved spot moving off; next-to on the nearest free tile; the two-tap move; deselect. The old cases moved off the castle.
  - The route test: a spot on the castle and one on a city are refused.
  - `e2e/desk-map-plans.spec.ts`: a tap on the castle says "Not allowed here: on the castle." and places nothing. The first spot is then tapped in the mud.

## Decisions
- **The move takes two taps** (aim, then confirm on the same tile), as tactics games do. One tap would move a spot whenever an officer tapped empty ground to deselect it. Deselecting is a tap on the selected spot.
- **A blocked saved spot may move anywhere.** With the nudge rule alone, a spot inside a city could never leave by nudges, because every tile on the way is blocked too. It stays marked until it is clear.
- **Taps beyond the grid are no longer clamped to its edge.** The hatched desk answers "Off the map", like the game.
- **Cities are drawn only on the planner**, as the task says. The desk KvK map is unchanged.
- **D176 amendment 2026-11-30b** records the rule, and that the cities are drawn now rather than "a separate layer later".

## Deviations
- None from the task. Not built, because they are out of scope: plan phases, order arrows and a map-room menu (listed in Next).

## Verified
- `pnpm vitest related --run` on the 13 changed source and test files: 144 files and 1,026 tests passed.
- **Deliberate breaks (9), all caught; each file restored to the same hash** (`scratchpad/breaks.py`):
  - spots may share a tile;
  - the castle square one tile smaller;
  - 11 × 11 cities;
  - the grid check ignoring the footprint;
  - the mud refused;
  - the route skipping the rule;
  - a nudge passing a blocked edge;
  - next-to taking the first ring tile, not the nearest;
  - a move made on the first tap.
- `heavy.sh pnpm check` at a82a6e8c: exit 0. 532 test files and 3,656 tests passed (27 skipped); prettier, eslint, tsc, drift and i18n passed (17 public and 3 desk languages up to date).
- `heavy.sh pnpm test:e2e e2e/desk-map-plans.spec.ts e2e/isolation.spec.ts`, on a build of the app code of a82a6e8c with a local Postgres of my own (port 54391): 41 passed, exit 0.
- **Shots,** 20 files in `orchestrator-tools/design/planner-1076/`, at 360 and 1280 px, light and dark. They come from a temporary Playwright spec, never committed, on the e2e seed:
  - `01-castle-blocked`: a tap on the castle;
  - `02-allowed-row`: three spots beside Sky Fortress, the first kept and selected, with the no-go squares lit;
  - `03-move-allowed`: the green aim, its path and "Tap again to move it here";
  - `04-city-blocked`: an aim on Sky Fortress, red, "On a city";
  - `05-nudge-blocked`: "Move right" into the next spot, refused.

## Open issues
- The PNG export draws neither the cities nor the blocked marks. It still exports a plan with blocked spots, which can't be saved.
- The selection corners are A2's fixed pixel size. Below about 5 px a tile, they are much bigger than a 3 × 3 piece (see `02-allowed-row-360-*.png`).
- Not tested on a real phone. WebKit was not run.
- The five-reviewer gate in MAP-BRIEF.md (designer, game designer, game artist, user persona, adversarial) has not run. No approved prototype exists for the placement feedback, so there is no side-by-side; the shots are the evidence.

## Next
- The reviewer gate on the shots in `orchestrator-tools/design/planner-1076/`.
- Follow-ups from the research, not built here: plan phases framed like turns (draft, orders given); orders drawn as arrows (the Hearts of Iron IV battle plan); a map-room menu.
- Cities and blocked marks in the PNG; disable Export while spots are blocked, if the owner wants that.
- City names (48 known on #1029) as tags on the planner's cities, once the 38 Lv1 names are known.

**Docs corrected under "Docs stay true":** D176 amendment 2026-11-30b.

What was missing from the task prompt? Whether a spot already inside a city (from an old plan) may move through blocked tiles. I allowed it, so it can be moved off at all.

PR: (added by the orchestrator)
