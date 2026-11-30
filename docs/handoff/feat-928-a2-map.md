# feat/928-a2-map — the desk KvK map at true scale (map A2), behind the flag `kvk-map-a2`

Part of #928. Built on 2026-11-30 from the latest `origin/dev`.

## Built
- **Flag:** `kvk-map-a2` in `lib/flags.ts` (D91, PostHog; off by default). The Insights page reads it with `isOn`, as the desk's debrief already does for `kvk-matchup`. With the flag off, the page and the map are unchanged.
- **True scale** (`app/(private)/_ui/kvk-map-true-scale.ts`, pure):
  - Each place is a 3 × 3 tile footprint centred on its coordinate.
  - The castle and its four turrets (±9) are drawn at their footprint: 21 × 21 tiles.
  - The camera is a centre in tiles and one scale in pixels per tile for X and Y. Every footprint scales with the zoom.
  - The grid is 1–1000. Beyond its edge the plot is grey.
  - Marks, labels and tap targets keep the square map's phone size (`PX` = 2.93 px per plot unit).
- **Layout:**
  - With the flag on, the map card leaves the Spread's main column and uses the page's whole content width under it. That is 974 px at 1280 and 1102 px at 1440 and 1920; the frame keeps its 1200 px cap.
  - The plot is square below 640 px, 4:3 from 640, 16:9 from 1024. Its height is at most 72% of the window and at least 240 px.
  - The note is above the plot, outside the image.
- **Navigation, d3-zoom only** (D175, `KvkMapTrueScale.tsx`):
  - Fit, + and − use the same buttons as today, with zoom limits from the whole grid to 15 tiles across the shorter side. Find centres the member at 40 tiles across.
  - A mouse drag pans. Ctrl or ⌘ with the wheel zooms, and so does a trackpad pinch. Two fingers pan and pinch.
  - A plain wheel and one finger scroll the page.
  - A resize keeps the view's centre and scale, or refits when the view was at Fit.
  - `clampCam` is the one rule for gestures, buttons and resizes; it is also d3-zoom's `constrain`.
  - The scene is loaded with `next/dynamic`, so d3 reaches the browser only when the flag is on.
- **Castle direction:** when no part of the castle's 21 × 21 square is on the plot, an arrow at the edge says "Castle", and a line above the controls says "Castle: {n} map views away" (EN/PT-BR/FR, singular and plural).
  - n = max(|dx| / plot width, |dy| / plot height) from the plot's middle, rounded, at least 1.
  - The line's room is always kept. The rule is in the D163 amendment 2026-11-30b.
- **The review's fixes:**
  - **Grouping:** a group's mark stands on its member nearest the group's average place, if it stays a tap target from other marks; then each member joins the nearest mark.
  - **Labels:** they stay inside the grid, so none crosses its edge line, and keep off the castle's true-size square.
  - **Selection:** four square corners, not rings.
  - **The note:** outside the image.
  - **Controls:** one row at 360 px in EN, PT-BR and FR. The A2 row is denser; the old row is unchanged.
- **Mud zone (#1020):** with the flag on, the "Fighting in the mud" plots draw places as 3 × 3 footprints and the castle with its turrets at true scale. Off, they draw dots and a ring, as today.
- **Reuse:** the A2 scene reuses `SceneData`, `sceneStep`, `Controls`, `Filters`, `ScenePick`, `MarkGlyph`, `Label`, `NoMatch`, `labelsOf`, `placeOf` and `linesOf`.
  - `labelsOf` takes a `Room` (default `PLOT`, today's units).
  - `placeOf` takes a scale.
  - `groupOf` and `ScenePick` take the plot's marks.
  - `Controls` takes `zoom`.
  - The two copies of the 1–1000 grid (`lib/private/kvk-map.ts`, `kvk-map-view.ts`) now read `GRID` from `config/kvk-map.ts`.
  - The Insights page's thanks-sheet setup moved to `quietShare` to keep the page under the 80-line rule.

## Decisions
- New **D175**: d3-zoom 3.0.1 and d3-selection 3.0.1, with the D172 checks.
- **D163 amendment 2026-11-30b**: true-scale geometry, groups, and the castle's arrow and line rule.

## Deviations
- **Wheel zoom needs Ctrl or ⌘.** A plain wheel always scrolls the page. This is the simplest rule that never traps the page (review fix 1). There is no on-screen hint yet.
- **One finger no longer pans on a phone;** two fingers do. Today's square map pans with a sideways one-finger drag. A one-finger pan would need our own gesture code on top of d3-zoom.
- **The map moves to the end of Insights when the flag is on**, under the Spread, at full width, after Squads, Raid Shield and time zones. Splitting the Spread around it would change the other cards' widths.
- **The turret size (3 × 3) is assumed.** It gives the 21 × 21 estimate. The castle glyph inside it is art, not a measured footprint.

## Verified
- `pnpm vitest related --run` on the changed files: 168 files, 1,292 tests passed. `pnpm check` via heavy.sh: passed (514 files, 3,486 tests; drift and i18n clean) after two fix rounds (an import-order blank line; SVG path strings that the copy check read as JSX text).
- New tests in `kvk-map-true-scale.test.ts` (19):
  - footprint and castle sizes, one scale, limits, grid clamp, Fit;
  - the castle rule in 8 directions on a 1200 × 600 plot, plus the edge case;
  - grouping at 45/46 px, the anchor, the blocked move and regrouping;
  - gestures;
  - the scene's castle line.
- `InsightsKvkMap.test.ts`: flag off renders exactly today's card; flag on draws the mud as footprints and leaves the old scene out.
- One deliberate break per rule, each caught and restored (hash checked): footprint 2 × 2 (2 tests failed), the castle rule with min instead of max (6), no re-anchoring of groups (1), a plain wheel taken (1), Fit by width only (1), the flag ignored in the card (3).
- `next build` with the flag: the d3 chunk is referenced by the page with the flag on and not with it off.
- Production build with `LOCAL_FLAGS=kvk-map-a2`, invented data, through a temporary route that is not committed. Chromium at 360, 640, 1024, 1280, 1440 and 1920, light and dark; WebKit at 360, light and dark; PT-BR and FR at 360.
  - No sideways scroll at any width.
  - The controls stay on one row everywhere.
  - Find on a far member shows the arrow and "9 map views away".
  - A plain wheel over the plot scrolled the page and left the map at Fit; Ctrl + wheel zoomed it.
  - A mouse drag opened no sheet.

## Open issues
- The castle's X and Y marks at the plot's edge, and the line under the map that says what they are (the 2026-11-29 review), are not built. At the whole-map Fit, a group mark can sit on the small castle.
- No independent UX review of the flagged build yet (the plan on #928 asks for one before the flag goes on).
- D175 needs the product-strategy persona and an adversarial reviewer (D172 point 4).
- Not built: pinch and rotation on a real phone, 200% text, and 2560 px. Performance with 1,800 places (public map) is not measured.

## Next
- UX review of the flagged build (#928), then the castle rulers, a wheel/two-finger hint if the review wants one, and the move of the map card's place on Insights if needed.
- When the flag is on for good: remove `KvkMapScene.tsx`'s gestures, `markersOf` and the square scene, and the flag.
- The public map (after the End) can reuse `kvk-map-true-scale.ts` with the default castle point.

What was missing from the task prompt? Where the full-width map goes on Insights, whose Spread keeps cards in a two-thirds column, and whether a plain wheel may zoom the map.

PR: (added by the orchestrator)
