# feat/1071-map-expand: Expand gives the true-scale maps the whole window

Part of #1071. Built on 2026-11-30 from `origin/dev` at 1426027d.

## Built
- `app/(private)/_ui/MapExpand.tsx` (new). It holds the shared control and layer:
  - `MapExpand` wraps a map and the parts that work with it. When expanded, the wrapper becomes `fixed inset-0 z-50 h-dvh`, with padding for the safe areas. It covers the bottom tabs and scrolls inside itself. It stays the same DOM element, so the map is not mounted again.
  - `ExpandButton` is a 44 px button in the plot's top right corner. It reads "Expand", and "Close" while expanded. Outside a `MapExpand` it renders nothing.
  - On Expand, `fullscreenOn` calls `requestFullscreen({ navigationUI: "hide" })` on the layer, inside the tap, where the element has that method. If the browser refuses, or the method is missing (iPhone), the expanded layer stays and no message is shown.
  - Close and Escape close the layer. Leaving the browser's fullscreen (Esc on desktop, the system back on Android) closes it too. Escape inside a `<dialog>` (the member's sheet) is left to that dialog.
  - Tab and Shift+Tab wrap inside the layer.
  - A hint at the top of the layer says how the map moves there.
- Scroll lock: `html:has([data-map-expanded]) { overflow: hidden; }` in `app/globals.css`, next to the modal sheet's rule.
- Gestures: `gestureOf(e, expanded)` in `kvk-map-true-scale.ts` takes a one-finger touch only when `expanded` is true. `useView` passes whether the plot is inside `[data-map-expanded]`. In the layer, `PLOT` uses `touch-none` instead of `touch-pan-y`, drops the 72svh cap and uses `h-[calc(100dvh-10rem)]`. Two fingers, the mouse drag and Ctrl or ⌘ with the wheel are unchanged.
- Desk KvK map (A2, `kvk-map-a2`): `KvkMapBody` wraps the Readout (the scene, the member trail and older place from #1044/#1061, the member's sheet, and the ‹ name › line) in `MapExpand` at true scale only. The square map is unchanged. `TrueSceneView` puts `ExpandButton` beside the plot. The "one finger scrolls the page" zoom hint is hidden in the layer.
- Map planner (`map-planner`): `MapPlanEditor` wraps the map, its notice and the selected spot's card in `MapExpand` (new small `PlanMapArea`, so the editor stays under the 80-line limit). `MapPlanMap` puts `ExpandButton` beside the plot.
- Copy: `insights.map.expand` and `insights.map.expand.hint` in EN, PT-BR, FR and RU. Close reuses `sheet.close`. `expandWordsOf(t)` in `kvk-map-scene-data.ts` builds the words for both maps. The desk stamps are updated (`i18n-check --stamp`; only these two keys were stale).
- Tests:
  - `kvk-map-true-scale.test.ts`: one finger only in the expanded layer.
  - `MapExpand.test.ts` (new): fullscreen is asked for with `navigationUI: "hide"`, and a refusal or a missing method is no error.
  - `e2e/desk-map-plans.spec.ts`: a new test with `requestFullscreen` stubbed to reject. It checks that the layer covers the viewport, `fullscreenElement` stays null, the page behind is locked, the view is kept (still zoomed in while expanded; the axes line is the same after Close and after Escape), and Close and Escape both close the layer. Plan creation moved to `makePlan`, which both tests use.

## Decisions
- One layer element that changes class, not a portal or a `<dialog>`. The plot stays mounted, so d3-zoom keeps its transform, and `useView`'s ResizeObserver keeps the centre and zoom at the new size (Fit stays Fit). A modal `<dialog>` would have needed the map inside a closed dialog from the start.
- The Expand button sits in the plot's corner, not in the Fit/+/− row. The A2 row is kept to one line at 360 px in EN, PT and FR (issue 928).
- On the KvK map the layer takes the whole Readout, so the ‹ name › member line is still there when expanded.
- In the layer, the plot height is `100dvh − 10rem`. The note and the controls stay above it (D163: the note always sits beside the plot), and the layer scrolls to reach what is under the plot.
- Flags: nothing new. Both maps render only behind their flags (`kvk-map-a2`, `map-planner`), so with a flag off nothing changes.

## Deviations
- The issue lists "focus stays inside it" under expanded mode but not under Tests. It is built (Tab wrap) and has no test.
- The one-finger pan is tested as a unit (`gestureOf`), not by dispatching touch events in e2e.
- `D175` gets a dated amendment: one finger moves the map in the layer.

## Verified
- `pnpm vitest related --run` on the changed files: 141 files, 978 tests passed.
- `pnpm check` (heavy.sh): exit 0. 527 files passed and 5 skipped; 3597 tests passed and 27 skipped. i18n is up to date in both sets.
- e2e `desk-map-plans.spec.ts` and `desk-insights.spec.ts` (production build, own Postgres 18 cluster, phone and wide): exit 0, 22 passed.
- Deliberate breaks, each restored and checked by hash:
  - `gestureOf` with two fingers always: the unit test failed.
  - `fullscreenOn` without `.catch`: the unit test failed.
  - Scroll-lock CSS removed: e2e failed on both widths ("visible", not "hidden").
  - Escape handler removed: e2e failed (layer count 1).
  - Layer content remounted on toggle: e2e failed (Fit `aria-pressed` "true").
- Screenshots of the expanded and closed map and planner, at 360 and 1280 px, light and dark, on the e2e seed (invented data; `kvk-map-a2` also on): the orchestrator has the paths. The seed KvK has no stored places, so the KvK shots show the grid, the castle and the controls.

## Open issues
- Not tested on real devices: native fullscreen on Android Chrome and iPadOS, and the iPhone fallback.
- With native fullscreen, Esc on desktop goes to the browser first. It leaves fullscreen, which closes the layer, so one Esc closes both. This matches the issue.
- The phone's back gesture does not close the layer (the issue does not ask for it). A modal sheet owns a history entry; the layer does not.

## Next
- Device check: the owner taps Expand on an Android phone (fullscreen hides the bars), an iPad and an iPhone (layer only). On each, the owner tries one-finger pan and two-finger pinch.
- Later maps from the issue (the public map, the war room) wrap their plot in `MapExpand` and put `ExpandButton` beside it.

What was missing from the task prompt? Whether the KvK map's ‹ name › readout line belongs in the layer, and how tall the plot should be inside it. I put the readout in the layer and used `100dvh − 10rem`.

Docs corrected under "Docs stay true": `docs/decisions/D175-d3-zoom-for-the-kvk-map-gestures.md` (dated amendment 2026-11-30b).

PR: (added by the orchestrator)
