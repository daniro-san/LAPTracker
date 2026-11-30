# feat/928-a2-finish — map A2's leftovers, its reviews, and one castle point

Part of #928. Cut on 2026-11-30 from `origin/feat/928-a2-map`; rebased onto `origin/dev` after PR #1042 was squash-merged.

## Built
- **The castle's X and Y marks** (flag `kvk-map-a2` on):
  - While any part of the castle's square is on the plot, a small mark in a 12 px strip below the plot and one in a strip to its left stand at the castle point's X and Y (`castleTicks`, `CastleTicks`).
  - The marks are outside the plot, so no group mark or label covers them.
  - A line under the plot says what they are: "The marks below and to the left of the map are the castle's X (500) and Y (500)."
  - Off the plot, the arrow and "map views away" show instead.
- **Zoom hint** under the plot, always on screen, in EN, PT-BR and FR: "Zoom: Ctrl or ⌘ with the wheel, or two fingers. A plain wheel or one finger scrolls the page."
- **One castle point (owner, 2026-11-30; a fix, with the flag on or off):**
  - Removed: the "Castle point (optional)" form (`KvkCastleForm.tsx`), `POST /api/w/[slug]/kvk-castle` and its test, `castleInput`/`saveCastlePoint`, `castleOf`/`saveCastle`, `KvkMap.castle`, the form's copy in three languages, and `KvkMapBody`'s `children`.
  - **A stored point fed figures, so this PR changes them:** the map's castle, Fit's centre, the arrow and "map views away", and the legend's "(x, y)" all followed a saved point. They now read `CASTLE` from `config/kvk-map.ts`.
  - The mud counts already used `CASTLE_ZONE` and are unchanged.
  - The columns `workspaces.castle_x`/`castle_y` stay, unread (see Open issues).
- **Sizes confirmed in the game (owner, 2026-11-30):** each turret is 3 × 3 tiles, at the corners of the castle's 21 × 21 square (tiles 490–510).
  - The drawing already matched.
  - A test now checks the exact tiles.
  - `config/kvk-map.ts` and the D163 amendment 2026-11-30c record the sizes.
- **Fixes from the reviews:**
  1. **Fit:** the widest zoom keeps Fit's margin (`limitsOf.min = (short − 2·PAD) / 1000`), so a member on the grid's edge is drawn whole, with its label room, at a whole-grid Fit.
  2. The castle marks moved into strips outside the plot (see above).
  3. **Legend (flag on only):** three rows, for a member's 3 × 3 footprint, the castle with its turrets (21 × 21), and the grey beyond the grid.
  4. **Height:** the plot's minimum height is `240px`, not `15rem`, so 200% text doesn't stretch it.
  5. **Stale copy:** "The note beside the map applies to them too" (other alliances) now reads "The note about last known places applies to them too", in three languages. This line shows with the flag off too.
  6. **Page zoom:** a Ctrl/⌘ wheel on the plot is always cancelled, also at a zoom limit. Before, d3-zoom let it through there, and the browser zoomed the page.

## Decisions
- D163 amendment 2026-11-30c: one castle point, confirmed sizes, the castle's X/Y marks.
- D71 amendment 2026-11-30: the castle point form is removed.
- D175 amendment 2026-11-30: the D172 point 4 verdict ("keep with conditions"), a net saving of about 80–100 lines stated plainly, one finger continuing after a pinch, limited pen support, `zoom()` built during SSR (harmless), and the conditions.

## Deviations
- The marks show no number beside them. The line under the plot gives the point.
- The stale-copy fix changes one line of the flag-off card's text (fix 5). Otherwise the flag-off render is unchanged.

## Verified
- `pnpm vitest related --run` on the changed files: 138 files, 947 tests passed (after the last round).
- `pnpm check` via heavy.sh after the rebase onto `origin/dev`: passed (519 files, 3,519 tests; drift and i18n clean).
- Deliberate breaks, each caught and restored (hash checked):
  - marks drawn while the castle is off the plot (2 tests failed);
  - the old `limitsOf.min` (2);
  - marks on the plot's 0 edge, an earlier step (1).
- **Production build** with a temporary preview route (invented data, not committed): Chromium at 360, 640, 1280 light and dark (Fit and zoomed), Find at 360 and 1280, 2560, 200% text at 360 and 1280, PT-BR and FR at 360, flag off at 360 and 1280, and 1,800 places at 1280; WebKit at 360 light and dark.
  - No sideways scroll anywhere, except 200% text at 360: 217 px, the same with the flag off.
- **Frame time** (rAF deltas during Ctrl+wheel zoom and drag, Chrome):
  - 93 places at 1280: p50 16.7 ms, p95 16.8 ms, no long tasks.
  - 1,800 places at 1280: p95 267 ms, max 317 ms, 43 long tasks. At 360: p95 217 ms.
  - The cost is `marksOf`: in Node with 1,800 places it took 18 ms at Fit and 57–120 ms zoomed in, and it runs twice per render.
- **Reviews:**
  - **Designer persona:** the flag can go on after the Fit edge bug (fixed) and a real-phone two-finger test.
  - **Product-strategy persona:** approves D175 with conditions.
  - **Adversarial reviewer:** keep with conditions; found the page-zoom bug (fixed).
- Screenshots (local only, not committed): `/private/tmp/claude-502/-Users-danilordasilva-orca-workspaces-LAPTracker-unicornfish/565c8119-ac78-4657-a706-6d8b337e03fe/scratchpad/shots/`.

## Open issues
- **Needs the owner's devices before the flag goes on:**
  - a trackpad pinch in macOS Safari (it may send `gesture*` events, which d3-zoom ignores, so the page would zoom);
  - two-finger pan and pinch on a real iPhone (Safari) and a real Android phone (Chrome).
- `workspaces.castle_x`/`castle_y` are unused. Dropping them needs a migration; I did not do it in this PR.

## Next
- The owner's device tests above, then turn the flag on.
- **Fit is set by the farthest member:** one far place makes Fit show the whole grid, and 56–74 members become one mark. Options are a "Castle" view button (about ±60 tiles), or a Fit that frames most members and points to the rest; the second needs a D163 amendment.
- **Performance, before the public map (1,800 places):**
  - pass `marksOf`'s result from `KvkMapTrueScale` into `TrueSceneView` instead of computing it twice;
  - bucket places into HIT_PX cells, so grouping no longer compares every pair.
- **WebKit, three presses of +:** the screenshot read "X 376 to 626" (4×) where Chromium read 8×. Re-run it and read the "Map squares" line: this may be capture timing or a lost press.
- **Find on a phone:** the member sheet covers the plot, so the officer can't see the place until they close it. This is the same with the flag off.
- **The owner should know:** after Find, "Castle: n map views away" works as a rough distance for that member. D163 2026-11-30b accepts this.
- **Two-finger check:** it counts fingers anywhere on the screen (`touches`, not `targetTouches`), so a thumb resting outside the plot turns a one-finger swipe on it into a pinch. Only platform code can fix this fully.
- Remove the square scene, `markersOf`, its gesture code and the flag within one release of the flag going on for good (D175 condition).
- A migration to drop `workspaces.castle_x`/`castle_y`.

Docs corrected under "Docs stay true": `config/kvk-map.ts`'s comments (sizes, the one castle point), `lib/schema.ts`'s comment on the castle columns, D163, D71 and D175 (dated amendments). The A2 handoff (`feat-928-a2-map.md`) still says there is no zoom hint and that the turret size is assumed. That file is a dated record; this handoff supersedes those two points.

What was missing from the task prompt? Where the castle's X/Y marks should sit (the prototype that showed them was lost), and whether the castle-point columns should be dropped by a migration now.

PR: (added by the orchestrator)
