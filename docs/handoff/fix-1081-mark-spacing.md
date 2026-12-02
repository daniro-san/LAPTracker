# fix/1081-mark-spacing — space other alliances' marks from members' marks (2026-12-01)

Part of #1081 (A2 map, #928).

## Built
- `othersAt` and `OTHER_MOVE_TILES` (70) in `app/(private)/_ui/kvk-map-marks.ts`: the shared rule that places other alliances' dotted marks at a view.
  - An alliance mark stays at its centre when it is a tap target (`HIT_PX`, 45 px) from every member's mark and from the alliance marks placed before it.
  - Otherwise it moves to the nearest spot that is, at most the smaller of a tap target and 70 tiles from its centre, with the whole diamond inside the sheet's edge and 3 px to spare.
  - With no such spot it stays at its true centre.
  - Members' buildings and rings never move.
  - The result is returned in tiles, so the existing drawing and tag code use it unchanged.
- `sheetOf`: pulled out of `marksOf`, because `othersAt` uses it too.
- The desk's true-scale map (`KvkMapTrueScale.tsx`, `useTags`) passes the spaced alliances to the plot and the tags. The Now map and the debrief KvK map both get this, because both render through `KvkMapBody` → `KvkMapTrueScale`.
- `Other` (`KvkMapEngraved.tsx`): a paper-coloured outline under the dotted diamond, so a mark left on a member's ring stays apart from it. This is shared, so the planner's alliance marks get the outline too.
- `withOthers` (`kvk-map-others.ts`, shared with the planner): an alliance shown short of "TAG · n" (tag alone, or no tag) is now named with its count in the "Other alliances in view" line under the map. Before, only alliances with no tag at all were named there.
- D163: a dated amendment (2026-12-01, issue 1081).

## Decisions
- **Truth of place wins over spacing** (panel, round 1). A move is capped in tiles as well as pixels. At 360 px Fit a tap target is about 175 tiles, so no alliance mark moves there; it stays on its centre, over the ring, with the paper outline.
- **70 tiles** is the smallest cap that still clears all three alliances at 1280 px Fit in the 558-member case. The values measured at 60 / 70 / 75 tiles are in the Verified section.
- **No leader line.** A move is at most a tap target and at most 70 tiles. That matches the members' mud-edge nudge, which has no line either. The panel accepted this.
- An earlier version is rejected and recorded here: it moved marks up to two tap targets and onto the hatched frame, or to the spot with the most room. At 360 px it put TIN about 225 tiles off, on the wrong side of the castle, and MSH and BRK on the edge rule.

## Deviations
- **The planner draws its alliance marks at their raw centres.** `MapPlanOthers.tsx` and `MapPlanMap.tsx` match `MapPlan*.tsx`, which the task said not to touch. The planner already gets the shared outline and the shared "named with its count" line. In the planner, alliance marks are drawn under the pieces and are not tap targets. Adopting the spacing takes one line in `MapPlanMap.tsx`: `const clusters = props.others?.clusters && othersAt(props.others.clusters, marks, view.cam, view.size)`.
- The issue asked for a full tap target of clearance on the 558-member case at 360 and 1280. At 1280 the test checks it. At 360 the panel's rule (truth of place wins) leaves the marks at their centres, and the test checks exactly that.

## Verified
- Tests in `kvk-map-a2-panel.test.ts`, one per behaviour:
  - 1280 full tap target;
  - the move cap (tap target and 70 tiles) and the sheet edge, at 360 / 200 % text / 1280 and at 1× / 2× / 4× Fit;
  - no free spot means the mark stays at its centre;
  - the only mark that moves is the alliance's;
  - an alliance short of "TAG · n" is named with its count;
  - the desk draws each mark where it was spaced to, over a paper outline.
- Deliberate breaks, each restored with the file hashes checked:
  - no spacing;
  - desk not wired;
  - no tile cap;
  - no sheet margin;
  - count dropped from the line;
  - no outline.
  Each break failed its test.
- Gates on the final code, each through heavy.sh:
  - `pnpm vitest related --run` (5 changed files): 10 files, 115 tests passed, exit 0.
  - `pnpm check`: exit 0.
  - e2e `desk-insights.spec.ts` + `isolation.spec.ts` (phone and wide): 55 passed, exit 0. This ran on a private Postgres 18 cluster on port 54381, set up as `pnpm db:local:start` does (`--auth=password`, which the Neon driver needs).
- Nearest member's mark at 1280 Fit, many case, before → after: 13 / 14 / 6 px → 46 / 46 / 46 px. Moves: 61 / 61 / 70 tiles in the unit test's view; the panel measured about 33 / 32 / 46 tiles on the shots.
- Cap measurements on the many case at 1280 Fit: 60 tiles left TIN at 6 px; 70 and 75 tiles cleared all three.
- Design panel (designer, game artist, war lead): round 1 CHANGES REQUIRED, round 2 APPROVE.
- Shots: `orchestrator-tools/design/marks-1081/`. `before-*` is the original code, `after-*` / `compare-*` is the rejected round-1 version, and `r2-*` / `r2-compare-*` is the approved version. They are at 360 px, 360 px with 200 % text and 1280 px, light and dark, with the line under the map. They were taken with `shoot.mjs` from a temporary, uncommitted preview page; its source is saved there as `preview-page.tsx`.

## Open issues
- Nice to have from the panel: a slightly stronger centre dot on alliance marks in dark mode.

## Next
- The planner adopts `othersAt` (the one line above) once the planner agent's `MapPlan*.tsx` work merges.
- Optional: a stronger dark-mode centre dot on `Other`.

What was missing from the task prompt? A limit in game units on how far an alliance mark may move, and whether it may leave the grid's sheet. The panel set both in round 1.

Docs corrected: docs/decisions/D163 (dated amendment).

PR: (added by the orchestrator)
