# fix/a2-engraved-turrets: the castle's turrets drawn by the castle's engraver

Owner feedback (2026-12-01): "as torres ficaram bem cagadas comparadas com o castelo". The four turrets on the desk KvK map (A2) were hand-drawn, flat, front-facing cones. The castle is an engraved three-quarter drawing.

## Built
- **Engraver in a durable folder:** `orchestrator-tools/design/engraver/` (not in the repo). It is copied from `LAPTracker-mapa-2026-11-28/a2/redraw/`, and its dependencies install there from its own lockfile.
  - It still redraws the castle and the abbey byte for byte the same as the saved A2 and A2-fixed art.
  - New: a `turret` model in `engraver/models.js`, made with the same `kit.tower` as the castle's corner towers: battered foot, shaft, corbelled crown with 8 merlons, conical roof with finial, one slit, and an arched door in a small stone porch.
  - New: two turret jobs in `redraw.mjs`, using the castle's recipe, camera (42° elevation, 12° turn), light and hatching at the castle's own scale (`atCastleScale`).
  - New: `to-ts.mjs`, which prints the app's constants.
  - New: a README with how to run it.
- **App:**
  - `kvk-map-engraving.ts`: new `TURRET_ART` and `TURRET_TINY_ART`, generated.
  - `kvk-map-art-size.ts`: new `ENGRAVED.turretFoot` (the 3 × 3 tiles' share of the picture) and `ENGRAVED.turretPoint` (the middle of the shaft, which stands on the turret's config point).
  - `KvkMapEngraved.tsx`: `Turret` now draws the engraved art through the castle's own `Layers`, so it has the same light and dark plates (`e-ink` / `e-scratch`) and tokens. It takes `tiny`.
  - New `tinyAt(castlePx)` is the one rule for when the castle uses its simple cut, and its turrets now follow it.
  - The hand-drawn `TURRET`, `TURRET_LIFT` and `TURRET_HATCH` are removed.
  - `KvkMapFrame.tsx` and `KvkMudPlaces.tsx` pass `tiny`.
- **Unchanged:**
  - the turret points from `config/kvk-map.ts`;
  - the drawing order (turrets over the castle);
  - `turretSide` (symbol at a distance, 3 × 3 footprint up close);
  - the tap targets and names (`data-turret`).

## Decisions
- **Line weight:** the app never draws a turret narrower than its symbol (`turretSymbol`). So while the castle is small, a turret is drawn at up to 1.2 times (full cut) or 2.2 times (simple cut) the castle's scale. The outlines are thinned to 0.8 and 0.45 so that they are never heavier than the castle's.
- **Point:** the middle of the shaft stands on the config point, as the old turret's body did. The roof rises above it.

## Deviations
- Size: `kvk-map-engraving.ts` grows from 116,739 to 127,824 bytes (+11.1 KB, about 9.5%). The paths are simplified with the castle's tolerances, scaled to the turret's picture.

## Verified
- `pnpm vitest related --run` on the 5 changed files: 10 files, 159 tests passed. The existing test that puts the turrets at their config points passes unchanged.
- `pnpm check` via heavy.sh: exit 0. 531 test files passed (5 skipped), 3,647 tests passed (27 skipped); drift and i18n clean.
- `desk-insights` e2e via heavy.sh: **not passed, environment.** I ran it on my own Postgres 18 cluster in the scratchpad (port 55417, other ports moved off the defaults).
  - All 18 tests failed at the first `Insights` heading. The server logged `Database query failed: select workspaces (08P01)` (protocol violation) through the db:local bridge, before any map rendered.
  - The cluster was first set to trust auth, then to scram. The second run failed the same way, so I stopped after two rounds.
  - The default cluster on port 54320 was not running.
- **Crops:** before | after, at 360 and 1280 px, light and dark, at the closest zoom (panned to the south-west turret), a mid zoom and Fit. They are in `orchestrator-tools/design/turrets/`, 12 PNGs. They came from a temporary preview route with invented places (not committed) on `next dev` with placeholder env.
- **Review (lean):**
  - Game artist: PASS ("same hand" as the castle).
  - Product designer: PASS (the castle still reads first; no turret line is heavier than the castle's).
  - Their shared should-fix was a dark porch blot at the door. It is fixed: the door is now set in a wider stone porch. Both passed again on re-review, with no must-fix items.

## Open issues
- At Fit on 360, the turret right of a member near (486, 512) touches that member's building. This was already the case before this change.
- Reviewers' optional items, not done:
  - a paper halo round the finial where it crosses the castle wall;
  - a parapet overhang in the simple cut;
  - the porch's left edge nearly doubles the foot's outline at 360 close.

## Next
- Follow-up: the overlap between turrets and members' buildings at Fit (above).
- Follow-up: `map-plan-png.ts` (the planner's PNG export) draws its own turrets with Canvas 2D. A second drawing of the same landmark could use the engraved paths through `Path2D`. Not touched here: the planner is another agent's area.
- Check the north-west turret next to the "Mud" label at 200% text.

Docs corrected under "Docs stay true": none needed. D163's "round towers in the castle's manner" is still true.

What was missing from the task prompt? Where a turret's point should sit in its 3D picture (I kept the old rule: the body centred on the point), and that the symbol-size clamp makes turrets larger than the castle's scale at a distance.

PR: (added by the orchestrator)
