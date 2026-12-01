# feat/1118-planner-followups: stable spot numbers, edge pan, engraved PNG, toolbar, second finger

Closes #1118. Built on 2026-12-01 from `origin/dev` (e02c5e4f). Behind `map-planner`; no new flag, no new dependency, no migration.

## Built
- **Stable spot numbers.** Each spot in `map_plans.items` carries `n`.
  - Moving a spot never renumbers the others.
  - A new spot takes the number after the highest.
  - A removed spot leaves a gap.
  - "Renumber spots" closes the gaps and keeps the order. It shows under the spots list only while there are gaps, with a line: "Not in use: 5, 12 … numbers already given in orders change".
  - The save route refuses two spots with one number (`numbered_twice`) and numbers above 9999.
  - A plan started from places is numbered in reading order (`numbered` in `lib/private/map-plan-rules.ts`, which also holds `readingOrder` now).
  - A plan stored without numbers (every plan from before, and any the old code writes during the deploy) is numbered in reading order when it is read (`numberedOnce` in `lib/private/map-plan.ts`). These are the numbers it showed before, and the next save stores them.
  - The list of spots and the PNG's list read in number order.
  - Up close (footprint 36 px or wider), each kept spot shows its number in its ground's top-left corner on the map.
- **Edge pan.** While a dragged piece is held within 40 px of the plot's edge, the map pans that way (`edgePan` in `map-plan-edit.ts`; `panBy` and `viewNow` in `useMapView.ts`; the loop is `useEdgeRoll` in `MapPlanDrag.tsx`).
  - The pan starts at a fifth of its speed and reaches 8 px a frame after about 0.8 s.
  - It stops away from the edge, at the map's limit, and on release or cancel.
- **Engraved PNG.** The PNG now draws:
  - each kept spot as the desk map's engraved building, with a large boxed number in the corner and the name at the foot of its ground, cut with "…";
  - each free spot dashed, with its number;
  - the castle and turrets as the map's engravings;
  - the map's sheet colour as the background.

  One recipe, `layersOf` in `KvkMapEngraved.tsx`, feeds both the map's SVG `Layers` and the PNG's `Path2D` painter. `BUILDING` holds the building's placement.
- **Toolbar.** Fit, + and − are the desk KvK map's icon buttons (`Control`, `ICON` exported from `KvkMapControls.tsx`). Add spots, Add member and Other alliances are chips.
- **Second finger.**
  - A second pointer pressed on the plot during a press cancels it: no move, no tap. The map goes back to where the drag began (`otherPointer`, the plot's capture-phase listener).
  - A non-primary pointer never starts a drag.
- **One castle size.** `CASTLE_SQUARE` and `CASTLE_HALF` in `map-plan-rules.ts`. `kvk-map-true-scale.ts` re-exports `CASTLE_HALF`, and `MapPlanPieces.tsx` uses it. The two copies #1005 reported are gone.
- **Copy:** new keys `mapPlan.renumber` and `mapPlan.renumber.gaps` in EN, PT-BR, FR and RU. They went through the translate-copy flow: translator agents limited to this worktree, then stamped. The main checkout was checked clean afterwards.

## Decisions
- **Next number = highest + 1, not the lowest gap.** A removed spot's number is not given to a new spot, so an order for that number doesn't silently point to a new spot. Exception: see Open issues.
- **Renumber keeps the numbers' order, not reading order.** It only closes gaps, so the fewest numbers change.
- **No migration.** Round 1 had a data migration (0107). The adversarial reviewer showed that the build runs `db:migrate` before the new code serves, so the old code could still write spots without numbers. Numbering on read covers both the old plans and that window, with one rule in TypeScript.
- **D172, the PNG:** Canvas 2D with `Path2D`, reading the map's own layer recipe. Weighed against serialising the SVG to an image (needs a style inliner and an async load), html-to-image or modern-screenshot, and canvg (dependencies). The comparison is recorded in the D176 amendment.
- **The PNG keeps the castle in frame** for bearings. The war lead and the designer accepted this in round 2.
- **WebKit:** see Verified.

## Deviations
- The castle and turrets in the PNG are now engraved too. The task named only the buildings; the designer asked for the castle in round 1, and it reuses the same painter.
- Kept spots show their number on the live map. This was not in the task; the designer marked it must-fix in round 1.

## Verified
- `pnpm vitest related --run` on the 24 changed code files: exit 0. 549 test files passed, 5 skipped; 3,755 tests passed, 27 skipped.
- `heavy.sh pnpm check` on 0dc2954f: exit 0. 549 files and 3,755 tests passed; prettier, eslint, tsc and drift passed; i18n up to date (17 public, 3 desk).
- `heavy.sh pnpm test:e2e e2e/desk-map-plans.spec.ts e2e/isolation.spec.ts --project=phone --project=wide`, on my own Postgres 18 (port 54711, password auth, stopped after), at 6fbab6d6: exit 0. 44 passed and 1 skipped (the two-finger test runs on the phone window only: it needs Chromium's CDP multi-touch).
  - The first run failed: the second finger landed under the bottom bar. The test now scrolls the plot into view first.
- **New tests, one per behaviour, each with a deliberate break.** Each break failed its test, and each file was restored to the same SHA-256 prefix:
  - **Numbers stay on move, remove and add; Renumber closes gaps** (`map-plan-edit.test.ts`). Break: a new spot takes count + 1. File `map-plan-edit.ts`, 5bb86241469196cd.
  - **Edge pan, with its ramp** (`map-plan-edit.test.ts`). Break: speed 0. File `map-plan-edit.ts`, 5bb86241469196cd.
  - **A plan without numbers opens numbered in reading order** (`map-plan.test.ts`). Break: no numbering on read. File `map-plan.ts`, c2c149f2e27dfff4.
  - **The save refuses two spots with one number** (`route.test.ts`). Break: the refine removed. File `map-plan-rules.ts`, fc954ae101f466fa.
  - **The PNG draws the building's light layers, number and name, and the engraved castle** (`map-plan-others.test.ts`). Break: no building. File `map-plan-png.ts`, 8cbf70bb7ae3e0d3.
  - **Kept spots' numbers on the map up close** (`map-plan-marks.test.ts`). Break: no numbers. File `MapPlanPieces.tsx`, 70154b466a0ece0e.
  - **A second finger cancels the drag** (e2e, phone). Break: the plot's capture listener unwired. The test failed with `[data-plan-origin]` expected 0, received 1. File `MapPlanMap.tsx`, 3da17af105e99035.
- **The old-plan numbering rule matches SQL too.** The same reading-order numbering ran as SQL on a scratch Postgres 18: an old plan got 1–4 in reading order, and an empty plan and an already numbered plan were left alone. That SQL is no longer shipped; the read-time rule replaced it.
- **Screenshots** are in `orchestrator-tools/design/planner-1118/` (`shoot.mjs`), taken from a temporary preview page with invented data. The page was deleted and never committed.
  - Rounds r1, r2 and r3, at 360 and 1280, light and dark.
  - Exported PNGs: `r*-07-png-*`.
  - Edge-pan ranges: `r*-edge-axes-*.txt`. Round 1 moved from X 451–462 to 493–503 in about 1 s; round 2 moved to 469–480.
- **Design panel (lean: designer, phone war lead, adversarial):**
  - Round 1: all three CHANGES. Must-fix items:
    - numbers missing on the live map's kept spots;
    - the Renumber line not shot;
    - small PNG numbers and too much empty space;
    - spots saved without a number becoming unsaveable after the deploy.

    All are fixed. The empty space in the PNG was answered by keeping the castle (accepted).
  - Round 2: all three APPROVE. The designer and the war lead both asked for bigger PNG numbers (should-fix). I made them about 1.5× larger and moved the building right of them (r3-07).
- **Not verified:**
  - WebKit. Playwright's WebKit has no multi-touch input, and CDP is Chromium-only. Synthetic PointerEvents would fail at `setPointerCapture`, because no real pointer is active.
  - A real phone.

## Open issues
- **Removing the highest number lets the next new spot reuse it.** Remove 24, add a spot, and it becomes 24 again. Fixing this needs a stored high-water mark per plan, which is a schema change.
- **A tab still on the old page after a deploy** can't save new spots: they have no number. The officer sees only the generic save error. A reload fixes it.
- **The unused-numbers line has no cap.** After many removals it gets long at 360 px.
- **A second finger landing on a piece's handle** cancels the drag but doesn't start a pinch. The first finger keeps the handle's capture, so d3-zoom sees one finger.
- **No "Move cancelled" line** after a second-finger cancel. The map snapping back carries it (designer, nice to have).
- **PNG names are cut with "…"** on narrow grounds. The list under the picture gives them in full.
- **The PNG frames the castle and the spots**, so a formation far from the castle is drawn small.
- **The toolbar wraps** "Other alliances" to a second row at 360 px. The locate icon has only an aria-label and a title (carried over from the desk map's design).

## Next
- Owner's phone check on dev: move a spot and see its number stay; remove one and Renumber; hold a dragged piece at the edge; put a second finger down mid-drag; export the PNG and post it in game chat.
- The open issues above. The stored high-water mark is the most useful for orders.

**Docs corrected under "Docs stay true":** D176 amendment 2026-12-01c. It updates phase 1's `items` shape (`n`) and the PNG paragraph (engraved buildings and castle), and records the castle size's one source.

What was missing from the task prompt? Whether the next new spot should fill the lowest gap or take the highest + 1. I took highest + 1, so a removed number isn't reused while it is in the middle.

PR: (added by the orchestrator)
