# feat/928-a2-approved-design: the desk's true-scale map as the approved engraved A2 prototype

Part of #928. Built on 2026-11-30 from `origin/dev`, rebased on dd8f2c70 (#1074, Expand). Behind `kvk-map-a2`; no new flag.

## Built
- **The mud as one measured square** (commit `fix(mud)`). `MUD = { lo: 450, hi: 550 }` in `config/kvk-map.ts` is the owner's in-game measurement of 2026-11-30. It replaces the 30-tile rule (`MUD_TILES` is removed). It is used by:
  - `inTheMud`, `tilesFromMud` (the larger of the X and Y distances to the square) and `inTheMudSql` in `lib/kvk-mud.ts`. Those reach the desk's counts, the mud plots, the trail's "N tiles from the mud" and the public per-alliance counts.
  - The texts that said "within {d} tiles" now say "the Royal City's square, X and Y {lo}–{hi}". That covers the desk in EN, PT-BR, FR and RU, and the public `kvkMud.lead` in all 17 languages (I edited the one clause by hand and stamped).
  - The tests check the edges: 450 and 550 are in, 449 and 551 are out.
- **The engraved art:**
  - `kvk-map-engraving.ts` holds the prototype engraver's castle cuts (`castle`, `castleTiny`) and building, as path data generated from the prototype's `art.json`.
  - `KvkMapEngraved.tsx` draws the building, the kills plate (4 states), the group rings, the shield jar, the selection ring, the other alliance's dotted mark, the castle dial, the castle picture, a hand-drawn engraved turret, a base's ground tile, the desk hatching and the mud stipple.
  - The colours are map tokens mixed from paper, ink and plum (`.engraved` in `app/globals.css`), with ink lines in light and scratch lines in dark.
- **The frame** (`KvkMapFrame.tsx` plus `kvk-map-sheet.ts`, one module for the desk map and the planner):
  - The Y ruler; the plot with the hatched desk, the sheet's graduated border and coarse grid, the mud with a "Mud" label, the paper grain, the castle and turrets, then the marks.
  - The foot holds "Last known; may be hours old or on another server" and "Scale: N coordinates", then the X ruler.
  - The castle's X and Y tabs sit on the Y ruler's edge and the foot's top edge, outside the plot.
  - `PLOT` is the prototype's: square, and capped at the window less 15rem except on a phone held upright.
- **Marks** (`KvkMapMarks.tsx`):
  - Each member is an engraved building. Its kills plate is left out where it would be cut off or crowd the chosen member's ring.
  - Up close (3 tiles ≥ a 45 px tap target) the building stands on its 3 × 3 ground at real size.
  - Groups are numbered rings; other alliances show "TAG · n" beside a dotted mark.
  - Names are boxed tags. Where the two-line tag has no room they go side by side ("Name · +1.2K"), and they may stand on the hatched desk but never on the border.
  - Turrets are named on tap. The castle dial is a tap target that goes to the castle.
- **Behaviour:**
  - Tapping a group zooms in on it (`openedAt`). Where no closer view parts it, its list opens.
  - The closest zoom is about 29 px a tile, as in the prototype.
  - Back (`useMapView.ts`) goes to the previous view.
  - "In this view: N members" lists what is on the plot, with Zoom in and List for groups (`KvkMapInView.tsx`).
  - The controls row has icon buttons for Fit, Back, +, − and Find, with Names at the end (`KvkMapControls.tsx`).
- **Fit to most** (`fitOf`): it frames the castle plus 90 % of members and other alliances' centres. It leaves out the rest only when holding them too would make the view more than 2× wider.
  - Edge arrows (`pastEdgeOf`) show where the left-out members are, with how many.
  - A line reads "Fit shows N of M members", with Show everyone (`fitAllOf`).
  - The planner keeps a Fit that holds every spot.
- **Legend:** engraved swatches, plates on the band rows, and rows for the other alliances, rings, castle, mud, dial, edge arrows, ground, sheet, hatching, trail, ghost and "some names are hidden". In EN, PT-BR, FR and RU.
- **Beyond the prototype, from MAP-BRIEF.md:**
  - eased moves: Fit, a group's tap, Find, the castle and Back glide over 420 ms, with no new dependency; they jump at once where motion is reduced;
  - the member's trail draws on when the reading changes;
  - a faint paper grain under every mark;
  - engraved turrets;
  - the mud band.
  Reason: the brief asks for motion that feels physical, ink-and-paper texture and landmarks drawn with care. None of these hides a figure or adds a fact.
- **The planner and the mud plots** use the same frame and drawings. No grey squares and no house-and-dot icons remain on any true-scale view.
- **Tests:**
  - `kvk-map-engraved.test.ts` (new): group tap zooms or lists; Fit leaves the far member out and points to it; Fit takes everyone within 2×; each band's plate; no plate without gains or with Kills off; the turret drawing and target at the config points, and none while the castle is a symbol; the mud box against `inTheMud` at 449, 450, 550 and 551.
  - `InsightsKvkMap.test.ts`: the engraved legend in all four languages.
  - `lib/private/kvk-mud.test.ts`: the new edges.
  - Updated assertions for the closest zoom, the tabs and the ground tile.

## Decisions
- **Fit to most, as a dated D163 amendment (2026-11-30f).** The prototype's Fit, like the app's before, frames every member, so one far member shrinks everyone. 90 % and 2× are my choice: the smallest rule that leaves a real outlier out and never cuts a spread-out alliance. With the prototype's own "desk" data (members spread to all four corners), Fit still shows the whole map.
- **Scale bar and 3 × 3 ground kept, as the task asked.** The review of 2026-11-29 said to drop both. The owner's true-scale geometry of 2026-11-30 brought back the footprints. The ground shows only up close, and the bar measures the zoom, never a member. Recorded in the same amendment.
- **Turrets drawn only once the castle is at its size.** While the castle is a symbol, the symbol stands for the castle with its turrets. Four turret symbols on it would only make a blob. After the switch they follow the castle's own rule: a symbol first, then 3 × 3 tiles.
- **The castle line keeps the app's rule and wording** ("Castle: N map views away", measured from the plot's middle). D163 2026-11-30b records it. The prototype says "about N map views past the edge".
- **The middle castle cut (`castleSmall`) is left out:** about 45 KB gzip instead of 62 KB. Between 75 and 140 px the full cut is used.
- **Turret names** come from `CASTLE_ZONE`. A tap shows "North turret" and nothing else.
- **Mud drawing and legend line,** recorded in D163 amendment 2026-11-30e, with the counts change: places at 450–459 or 541–550 now count as in the mud.

## Deviations
- **The 360 px phone at Fit** (corrected after the panel's review): the prototype's "43" ring covers the castle symbol too, so the earlier claim that the prototype keeps the castle clear was wrong. The app now keeps the castle clear (item 2 below), so here the app differs from the prototype for the better. Group counts differ from the prototype's because the grouping is the app's own (#1049, review fix 1).
- **Removed as unused:** the old true-scale art in `KvkMapArt.tsx` (`GridGround`, `CastleGround`, `Footprint`, `CastleArrow`, `CastleTick`) and the dictionary keys `insights.map.castle.ticks` and `insights.map.legend.castleSquare`. Their meaning moved into the castle's legend row.

## Review fixes (panel of 2026-11-30, 14 items)
Rebased on origin/dev after #1073, #1074 and #1075.
1. **Expand off the plot:** a 44 px icon button (corner brackets; inward brackets for Close) at the right end of the foot, in the shared `MapExpand.tsx` and `KvkMapFrame.tsx`, so the planner gets it too. A sixth 44 px button does not fit the controls row at 360 px. Fit's icon is now a frame round a castle.
2. **Nothing covers the castle:** `castleBox` and `clearOfCastle` in `kvk-map-true-scale.ts`. A mark whose tap circle would reach the castle's drawing stands just outside it, with a fine dashed leader line and a dot back to its place. A place inside the castle's own 21 × 21 square stays where it is (D163 2026-11-30b).
3. **Groups never mix the mud's sides:** `marksOf`'s seeds and its join step both compare `inTheMud`. Tested with (476, 548) and (480, 554).
4. **Fit's 90 % counts members only,** and Fit always holds every other alliance's centre. D163 2026-11-30f is corrected to say so.
5. **Turrets redrawn:** round towers with a crenellated ring and a conical roof, as the castle's towers, hatched, with lines that scale with them, drawn over the castle's art. Before and after: `review-fixes/turrets-{before,after}-1280-{light,dark}.png`.
6. **The chosen member's strip:** a tap, Find or ‹ › chooses a member, and a plum strip under the plot shows "name · kills" and Details. Only Details opens the sheet, so the first pick never covers the map (`Mine` in `KvkMapTrueScale.tsx`; a new `details` action).
7. **No empty ground at the edge:** a ground tile is drawn only when its mark's point is on the plot, and never for a mark standing off the castle.
8. **No "…" where there is room:** tag widths are measured with canvas `measureText` in the tag's font, cached per line once the fonts are loaded. A name's cap is 8.6 letter heights, as in the prototype.
9. **200 % text:** the rulers keep 18 px with 12 px numbers, the foot's lines wrap, the plot's height cap is `100svh − 240px`, and the reading picker can no longer push the page wider. At 360 px and 200 %, `scrollWidth` is 360.
10. **Dark mode:** the "Mud" label is ink in dark, and the mud's edge is full plum (about 5:1 on the dark sheet). The stipple is lighter in dark.
11. **The note:** one line, "Last known places, not live", with the full note behind it as a disclosure (also inside Expand). The foot's warning stays.
12. **Legend:** 44 px pictures. The ground, sheet and hatching rows sit behind "How to read the sheet".
13. **Keyboard:** the plot is a focusable group with a label. Arrows pan 60 px, + and − zoom, 0 is Fit. A focus ring is drawn over the layers. The view's range is the plot's description. The drawing inside is aria-hidden, so there is no focusable-in-aria-hidden conflict.
14. **Docs:** GLOSSARY's "fighting in the mud" row (`MUD`), Deviation 1 above, D163 2026-11-30f, and the compare set re-taken with both pages settled for 3.2 s.

Not done (should-fix): the trail as an inked dashed route with arrowheads. Its draw-on animation uses the same dash property, so it needs its own design; this is a follow-up.

## Review fixes, round 2 (panel of 2026-11-30)
- **R1:** a ring set off the castle goes to the nearest spot round it (every 15°, just clear of the castle, then a step further out each time), on the plot, that is a tap target (`HIT_PX`) from every other mark. Test: a ring just outside the castle's square whose nearest side is 16 px from a building. The panel's 558-member case was not provided, so the test builds the same situation. The old nearest-side rule fails it.
- **R2:** rings on the two sides of the mud's edge move apart, each towards its own side by half the gap, or a ring by all of it beside a building (`apartAtMudEdge`). Test: rings at (476, 548) and (480, 554), 29 px apart at 4 px a tile; now at least 45 px apart.
- **R3:** only a group's ring is ever moved; a building stays at its place, even touching the castle. The callout is a solid hairline to a "+" of 7 px, with no dot and no dashes. Legend row in EN, PT-BR, FR and RU: "A number set beside the castle: its members are where the line ends." D163 2026-11-30f is updated to match.
- **S1:** turret outlines are 0.1 of the turret's units, about half what they were. The hatching is 0.06.
- **S2:** Fit's icon is a crosshair over a small castle.
- **S3:** other alliances' labels are placed before the members' (after the chosen member's). One with no free spot still shows, under its mark, while the mark is on the plot. Their marks are drawn over the buildings, and their labels have a light paper backing. Test: the faralliance case, 70 at (960, 40) plus one far member, at 360 and 1280.
- **S4:** the foot's text starts 6 px down, clear of the castle's X tab.
- **S5:** Expand stays 44 × 44 px at every text size. The foot's text takes the full width when Expand has no room beside it, and Expand goes under it, on the right.
- **Also:** tags at 200 % text are measured and spaced at that size, and an alliance off the plot no longer gets a fallback label in a corner.
- **Breaks (all caught; each file restored to the same hash):** the nearest side, not checked against other marks; no separation at the mud's edge; buildings moved off the castle too; alliances drawn under buildings; an alliance's label dropped.
- **Shots:** `a2-compare/review-fixes/round2/`: `callouts-{360,1280}-fit.png`, `faralliance-{360,1280}-fit.png`, `expand-{360,1280,360-200}.png` (with the new Fit icon), `turrets-after-1280-{light,dark}.png`, `strip-360-*.png`, `keyboard-focus-1280.png` and `mud-dark-360-mid.png`. The compare set in `a2-compare/` is re-taken with the fixed harness.

## Review fixes, round 3 (panel of 2026-11-30)
- **Callouts capped, never stacked** (`kvk-map-marks.ts`, split from `kvk-map-true-scale.ts`, which had passed 400 lines):
  - A settling pass first pushes any ring nearer than a tap target to another mark away from it, a building never moving. This generalises the round-2 mud-edge step, which ignored a third mark (that is how "18014" and "1193" stacked).
  - A ring set off the castle then stands at most a tap target beyond the castle's box, on the sheet, a tap target from every mark, and its line passes no mark. Crossing is judged short of its "+", because a mark across the mud's edge can stand right by the place.
  - Else it joins the nearest ring on its side within two tap targets. Else it docks with its centre on the box's edge. Else, as a last resort, it joins the nearest ring on its side.
  - Only a ring set off the castle has a callout; a mud-edge nudge (at most a tap target) has none.
- **Alliance labels never cover a member's mark:** "TAG · n" where there is room, else the tag alone, else a line under the map, "Other alliances in view: BRK 88, …", in EN, PT-BR, FR and RU. Labels are placed once in `TrueSceneView` (`useTags`), for the plot and the line.
- **Tests** (`kvk-map-a2-panel.test.ts`, with the prototype's saturday case and the panel's 558-member case in `kvk-map-a2-cases.test-helpers.ts`):
  - no two marks nearer than a tap target, and no castle callout longer than a tap target beyond the box, nor over a mark: saturday and many at 360 (a 276 px plot) and 200 % (208 px), and at 2× and 4× Fit;
  - a ring blocked on every side never goes further out;
  - a callout beside a building inside the castle's box;
  - alliance labels off every mark (faralliance and many);
  - an alliance with no room named under the map.
- **Breaks:**
  - Caught: callout spots out to three tap targets; no settling; an alliance label forced under its mark; no line for alliances with no room.
  - Not caught: the callout-crossing check. With the grouping and the tap-target rule, no crossing short of the "+" seems possible, so the check is defensive. Also not caught: the tag-only retry, which has no test of its own.
- **Remaining:**
  - In a scene built so that every spot round the castle is taken and no ring is near, a ring stays on the castle. It can't move without breaking a tap target.
  - Other alliances' marks are not spaced from members' marks; at 200 % a dotted mark can touch a ring.
- **Shots:** `a2-compare/review-fixes/round3/`: `saturday-360.png`, `many-360.png`, `many-360-200.png`, `faralliance-360.png`, `saturday-360-dark.png` and `many-360-dark.png`.

## Review fixes, round 4 (panel of 2026-11-30)
- **The join is limited.** A ring set off the castle joins another ring only when that ring stands within the cap (one tap target beyond the castle's box) and within a tap target of the ring's own place. The panel's rule alone (within the cap) still let the castle's 180 join "77", which stands 31 px from the box, for "257": every member landed within 90 px, so the panel's own 2× test passed. The second condition is what removes it.
- **The far last resort is gone.** With no spot, no ring and no dock, the ring stays at the castle where the settling left it: its place, or within a tap target of it. Putting it exactly back on its place could stack it 36 px from a mark the settling moved it away from (seen at 2× Fit), which round 1 forbids.
- **Spots, joins and docks keep every member within two tap targets** of the ring.
- **A callout whose place is outside the castle's box** never has its ring on the opposite side.
- **Tests** (`kvk-map-a2-panel.test.ts`; the phone plot is now the measured 272 px):
  - in many at 360 and 200 %, every ring is within two tap targets of each of its members' places;
  - no callout's ring is across the castle (saturday and many; 272, 208 and 1130 × 660 px plots; 1×, 2× and 4× Fit).
- **Breaks:**
  - Caught: the far join put back.
  - Not caught alone, but caught together: the side rule and the members' 2× limit. Each keeps callouts on their place's side by itself.
  - The new "within a tap target of its place" condition has no test of its own that fails without it; the shots show its effect.
- **Shots:** `a2-compare/review-fixes/round4/`: `many-360.png`, `many-360-200.png`, `many-1280.png` and `saturday-360.png`.

## Verified
- `pnpm vitest related --run` on the changed files: 66 files and 334 tests passed in `app/(private)/_ui` plus the mud tests. The copy test passed after stamping.
- **Deliberate breaks (9), each caught, each file restored to the same hash:**
  - group tap never zooms;
  - Fit always frames everyone;
  - every plate says "more";
  - the legend loses its mud row;
  - a turret target one tile off;
  - the turret drawing one tile off, in the shared helper and in the frame (the frame break first passed, so the test now checks the drawing too);
  - the mud drawn a tile wider;
  - `MUD` set to 450–549.
- `heavy.sh pnpm check`: exit 0, with 529 test files and 3,610 tests passed (27 skipped); prettier, eslint, tsc, drift and i18n (17 public and 3 desk languages up to date) all passed. The first run failed one test: the copy check read SVG path data in JSX as text. The paths moved to named constants, and the second run passed.
- `heavy.sh pnpm test:e2e`, on a local Postgres in the scratchpad (own ports): `desk-insights.spec.ts` 18 passed and `desk-map-plans.spec.ts` 4 passed, phone and wide, both exit 0.
- **After the review fixes,** at `da862afe`: `heavy.sh pnpm check` exit 0, with 530 test files and 3,624 tests passed (27 skipped) and i18n up to date. `heavy.sh pnpm test:e2e` for `desk-insights` and `desk-map-plans`: 22 passed, exit 0.
- **After round 2:**
  - `heavy.sh pnpm check` passed (exit 0): 530 test files and 3,627 tests passed (27 skipped), i18n up to date. The first run failed the copy check (the callout's "+" path as a JSX template string); the path moved into a function, and the second run passed.
  - `heavy.sh pnpm test:e2e` for `desk-insights` and `desk-map-plans`: 22 passed, exit 0, on `6f23c317`, before that one-line path change.
- **After round 3:**
  - `heavy.sh pnpm check` passed (exit 0): 531 test files and 3,639 tests passed (27 skipped), i18n up to date.
  - `heavy.sh pnpm test:e2e` for `desk-insights`, `desk-map-plans` and `isolation`: 59 passed, exit 0, on the build of `57af22b1` (the app code of the final commit).
  - The first e2e run failed the privacy guard: it strips the other alliance's centre from the map's answer by its exact JSON, and the centre now carries `tag` and `count`. `centreOn` (`e2e/fixtures/seed.ts`) now builds the same shape.
- **After round 4, at `7e174ca8`:** `heavy.sh pnpm check` exit 0, with 531 test files and 3,642 tests passed (27 skipped), i18n up to date. `heavy.sh pnpm test:e2e` for `desk-insights`, `desk-map-plans` and `isolation`, on a fresh build of that commit: 59 passed, exit 0.
- **Side-by-side images** (prototype | app) in `orchestrator-tools/design/a2-compare/`, 21 files: `map-{360,1280,1920}-{light,dark}-{fit,closest}.png`, `page-{360,1280,1920}-light.png` and `shot05-{rows-closest,rows-mid,castle-closest}-{light,dark}.png`. They use the prototype's own invented cases (taken from `window.__a2`), rendered through a temporary preview route that was never committed. Re-taken after the panel's fixes, with both pages settled for 3.2 s. Review-fix shots are in `a2-compare/review-fixes/`: `expand-{360,1280,360-200}.png`, `strip-360-find.png`, `strip-360-details-sheet.png`, `keyboard-focus-1280.png`, `mud-dark-360-mid.png` and `turrets-{before,after}-1280-{light,dark}.png`.
- **Review-fix tests** (`kvk-map-engraved.test.ts`): castle clear, the mud's sides, far alliance centres in Fit, and no ground off the plot. Breaks, each caught and each file restored to the same hash: marks may cover the castle; the mud rule removed (seeds and joins; seeds alone is redundant, since the join step separates the sides again); Fit drops the centres; ground drawn off the plot.

## Open issues
**Differences that remain, and why** (after the panel's fixes, items 5 and 6 below are built):
1. The castle line's wording and rule, as in Decisions.
2. Numbers read "+74.0K" in the app and "+74K" in the prototype: the app's `compact` formatter is shared with every page.
3. Tag widths are measured with canvas `measureText` in both, at the page's text size in the app, so names show or hide alike. Differences come only from where the groups fall.
4. Groups can differ from the prototype's, as in Deviations.
5. The strip is built, and shows whenever a member is chosen. The prototype's dock button for the dial is not built.
6. The keyboard on the plot is built.
7. Legend pictures are 44 px, as in the prototype, in the app's list with its counts.
8. App additions: Expand (#1074), now a 44 px button at the foot's right end and no longer on the plot; the turrets; the mud; the grain; the eased moves; the Fit arrows; the strip; and the callouts for rings set off their place.
9. Corrected (round 2): the prototype's marks are solid and its "43" ring sits on the castle. My earlier pictures were wrong. The harness took full-page screenshots, which resize the viewport during the capture. Both maps then laid themselves out again at the taller size, the prototype's "43" split, and its marks replayed their fade-in. The harness now captures within the viewport (the castle line scrolled to the top, a 3.5 s wait), and whole-page pictures open tall from the start, so nothing is resized during a capture.
10. The app keeps the castle clear of rings, as in Deviations; the prototype does not. A building is never moved, so one can touch the castle's symbol, as in the prototype.
11. A ring set off the castle stands at most one tap target beyond the castle's box, on its place's side, and never more than two tap targets from any of its members. With no such spot, it joins a ring only when that ring is within the cap and within a tap target of its place, else it docks on the box's edge, else it stays at the castle; it never joins a ring further away.

Not tested on a real phone. WebKit was not run.

## Next
- Owner's phone test of the flagged map. Then the five-reviewer gate in MAP-BRIEF.md (designer, game designer, game artist, user persona, adversarial).
- **References, from a short search; look and learn only:**
  - [d3-interpolate zoom](https://d3js.org/d3-interpolate/zoom) and [Observable's smooth zooming](https://observablehq.com/notebook-kit/ex/d3/smooth-zooming): moving the centre linearly and the scale by equal ratios, as van Wijk's smooth zoom does, is why the eased moves feel the same at every scale.
  - [The Hearts of Iron IV battle-plan dev diary](https://forum.paradoxplaza.com/forum/threads/hearts-of-iron-iv-45th-development-diary-19th-of-february-2016.909353/): plans drawn as arrows on the map read as orders, an idea for the planner.
  - [The Packsify Elixir Scramble guide](https://www.packsify.com/blogs/last-asylum-plague-elixir-scramble-strategy): players treat the castle as the focus, which supports keeping the castle prominent.
  - No public Last Asylum map tool turned up.
- **Planner follow-ups for #1076** (owner's notes on tactics games and manga; not built here): pick a piece, then a tile; footprint previews in green or red with "not allowed here"; plan phases framed like turns (draft, orders given); orders drawn as arrows; a map-room menu.
- Remove the square map (`KvkMapScene.tsx`) once the flag is on for good (D175 coexistence).
- A test for the eased moves (it needs a browser).

**Docs corrected under "Docs stay true":**
- D163: amendments 2026-11-30e and 2026-11-30f.
- D175: amendment 2026-11-30c.
- `docs/GLOSSARY.md`: "fighting in the mud" now says 450–550.

What was missing from the task prompt? Whether the prototype's keyboard panning and its `.mine` strip were in scope, and whether the review's "no scale bar / no ground" or the task's "scale bar and ground" should win. I followed the task.

PR: (added by the orchestrator)
