# feat/1113-planner-phone: planner on phones — drag pieces on the map, members drawn like the desk map, Add member

Closes #1113. Built on 2026-12-01 from `origin/dev` (98fd2533). Behind `map-planner`; no new flag.

## Built
- **Pieces drawn like the desk map (#1088's look).** `app/(private)/_ui/map-plan-marks.ts` lays out the plan's spots with the desk map's own code:
  - grouping: `marksOf`;
  - drawings: `Building`, `Rings`, `ChosenRing`;
  - tag rule: `withOthers`.

  The result, by zoom:
  - A spot kept for a member is the engraved building with a boxed name tag. A free spot is a dashed empty plot with its number.
  - Spots too close to tap apart become numbered rings, and a tap on a ring glides in (`openedAt`).
  - Once a footprint is 36 px or wider, every spot is a building on its true 3 × 3 ground.
  - From 60 px, each name sits at the foot of its own ground, cut to its width. At the plot's edge it stays on the visible part of its ground.
  - Below 60 px, the desk map's rule applies: a name with no room is left out. The selected piece always shows its name.
  - The selected piece and any blocked one always stand alone.
- **Other alliances' tags** now go through the same layout, `planTags`. `MapPlanOthers.tsx` draws only their marks and the lines under the map.
- **Drag on the map** (`MapPlanDrag.tsx`, Pointer Events):
  - Each lone piece has a transparent handle, at least 44 px and never smaller than its footprint.
  - A mouse drags any piece. A finger drags the selected one, whose handle is `touch-none`, so one finger elsewhere still scrolls the page.
  - While dragging: the footprint is green with "Let go to move it here", or red with the reason (`canPlace` through `dragTo`). A dashed outline marks the old place, with a dashed move line. The pointer is held inside the plot.
  - Letting go on green dispatches the existing `move` step. Letting go on red changes nothing.
  - `useMapView.ts`: d3-zoom ignores a press on a handle that drags alone (`data-drag`).
- **Keyboard and arrow path kept.** The tap-twice move, the X/Y fields and the arrow nudges in the card are unchanged. After picking a piece, the status line says "Drag it on the map to move it, or tap its new place twice."
- **Add member** (in the map's controls):
  - It lists the roster's members kept in no spot (`absentMembers`), A to Z, with "Find a member" above 8.
  - A pick dispatches `place`: a spot kept for them on the free tile nearest the view's centre (`freeNear`, generalised from `nextTo`). The new spot is selected.
- **The list of spots as text** is now a disclosure under the map, closed at first ("Spots (n)"), so a plan started from places doesn't read as a form full of names. The map is aria-hidden; the list is still the text alternative.
- **Copy:**
  - new keys: `mapPlan.dropHere`, `mapPlan.addMember`, `.hint`, `.none`, `.find` and `mapPlan.dragHint`;
  - reworded: `mapPlan.addHint`, `mapPlan.left.hint` (now "Place them with Add member.") and `mapPlan.noRoom`.

  EN, PT-BR, FR and RU went through the translate-copy flow (translator agents limited to this worktree; the main checkout was checked clean afterwards). I spot-checked the results, fixed `addMember.none` (FR) and `addMember.hint` (RU) by hand, and stamped them.

## Decisions
- **Drag, not floating arrows.** The panel chose drag: it reads as moving a piece in a tactics game, and the arrows stay in the card for keyboard users.
- **On a touch screen, tap first, then drag.** A finger on an unselected piece still scrolls the page.
- **D172:** I weighed the platform's Pointer Events against dnd-kit, @use-gesture/react and d3-drag. None is a dependency today. One handle and one press-move-release gesture need no library, so there is no new dependency.
- **The real map's grouping is kept at wide zooms.** Rings were chosen over overlapping buildings. Names are left out where they don't fit, as on the approved desk map (accepted by the panel).
- **Assumption:** "do not fill names into the form under the map" means the text list of spots under the map. I kept the list for accessibility and closed it by default.
- **D176 amendment 2026-12-01b** records the three changes.

## Deviations
- Free spots keep their reading-order number on the map. A ring shows a count. Both are told apart by shape only.

## Verified
- `pnpm vitest related --run` on the 11 changed code files: 146 test files and 1,034 tests passed.
- New tests, one per behaviour:
  - `map-plan-edit.test.ts`: the drag maps to a valid placement (green moves, red leaves the piece); Add member lists only absent members and places one near the centre.
  - `map-plan-marks.test.ts`: a plan started from places draws a named building per member.
  - `map-plan-others.test.ts` moved to `planTags`.
- **Deliberate breaks, each caught by its test, each file restored to the same SHA-256 prefix** (`map-plan-edit.ts` b745471af03046e3, `map-plan-marks.ts` 835d9d33f9889831):
  - the drag ignores the grab offset;
  - Add member lists everyone;
  - pieces carry no names.
- `heavy.sh pnpm check` on af7bc705: exit 0. 543 test files and 3,720 tests passed (27 skipped); prettier, eslint, tsc and drift passed; i18n up to date (17 public, 3 desk).
- `heavy.sh pnpm test:e2e e2e/desk-map-plans.spec.ts e2e/isolation.spec.ts --project=phone --project=wide`, on my own Postgres 18 (port 54694; stopped after): 43 passed, exit 0.
  - The first two runs failed before any test reached the app: the local cluster used `trust`, then `scram-sha-256`, and the Neon driver over the bridge needs `password` auth. That was setup, not code.
  - The e2e now opens the closed spots list, and places the unplaced member with Add member.
- **Screenshots:** `orchestrator-tools/design/planner-1113/` (`shoot.mjs`, `strip.mjs`), from a temporary preview page with invented data. The page was never committed.
  - Shots are at 360 and 1280, light and dark.
  - The touch drag was recorded frame by frame through CDP touch events.
  - Strips: `r3-drag-sequence-360-light.png` and `-dark.png`.
- **Design panel:**
  - Round 1: designer CHANGES, game designer APPROVE, game artist APPROVE, war lead CHANGES, adversarial CHANGES. There were 5 must-fix items: the refusal left after a drop, missing names up close, tags on shared edges, cut shots, and the Add member list at 50 members. All 5 are fixed.
  - Round 2: all five APPROVE.
  - Two of round 2's should-fix items are fixed (r3 shots): the selected piece always shows its name, and the filter field no longer has the browser's blue clear button.

## Open issues
- **Spot numbers follow reading order** (#1029's rule), so a moved spot can get a new number ("16" becomes "22"). An order given as "spot 16" can point elsewhere after a move. Follow-up: a stable number per spot.
- **No auto-pan during a drag.** At the plot's edge the piece stops, half under the scale strip.
- **Not verified:** a second finger during a drag (the first keeps its pointer capture; two-finger pan/zoom is d3-zoom's); a real phone; WebKit.
- **At mid zooms (footprint under 60 px), most names are left out** until a closer zoom or a tap, as on the desk map.
- **The PNG still draws plain squares,** not buildings.
- **Panel nice-to-haves:**
  - show the target X/Y in the drag tag;
  - arrange the arrow nudges as a d-pad;
  - a free plot vs ring legend;
  - toolbar chip styles (the filled "Other alliances" toggle reads as the main action).

## Next
- Owner's phone check: start a plan from last known places, tap a ring, pick a building, drag it, and use Add member.
- The follow-ups above. A stable spot number is the most useful for orders.

**Docs corrected under "Docs stay true":** D176 amendment 2026-12-01b. It updates the 2026-12-01 amendment's "so officers place them by hand".

What was missing from the task prompt? Whether the text list of spots under the map should stay. I kept it closed, as the accessible alternative.

PR: (added by the orchestrator)
