## D175 — d3-zoom for the KvK map's gestures (2026-11-30, owner direction on issue 928; checks by the build agent under D172; amends D7 and D68 for this map only)

Why: the owner approved continuing the map track on 2026-11-30, with map A2 built in the app behind a flag and "d3-zoom for gestures only, after its D172 checks" (issue 928, comments of 2026-11-29 and 2026-11-30). Today's square desk map has its own drag, pinch and slop code (`KvkMapScene.tsx`) and no wheel zoom.

**Choice.** The true-scale desk map (`app/(private)/_ui/KvkMapTrueScale.tsx`, flag `kvk-map-a2`) takes drag, wheel and pinch from `d3-zoom` 3.0.1, attached with `d3-selection` 3.0.1. d3-zoom only moves the view: it reports a transform, which `kvk-map-true-scale.ts` turns into the camera. Our code still does the grid limits (`clampCam`, also d3-zoom's `constrain`, so a gesture, a button and a resize follow one rule), Fit, Find, the groups, the labels, the lists and which events the map takes (`gestureOf`). No other d3 module is imported.

**Which events the map takes** (`gestureOf`): a mouse or pen drag with the main button; the wheel only with Ctrl or ⌘ (a trackpad pinch sends Ctrl); two fingers. A plain wheel and one finger stay with the page, so scrolling never gets stuck on the map (review fix 1). Double-click zoom is off, so a tap on a mark is only a tap. A drag longer than 6 px is not a click (`clickDistance`).

**D172 point 2 checks, 2026-11-30:**

- **Maintenance:** d3 org (Mike Bostock, Philippe Rivière). d3-zoom 3.0.1 and d3-selection 3.0.1 were released on 2026-11-03 (27 days before adoption), in a batch release of the d3 modules that moved them to pnpm, vitest, npm trusted publishing and one ES module bundle. 3.0.0 was 2021-06; the API is stable. Repositories are active and not archived (d3-zoom 23 open issues, d3-selection 16).
- **Security history:** no GitHub advisory for d3-zoom, d3-selection, d3-drag, d3-transition, d3-interpolate, d3-dispatch, d3-ease or d3-timer. d3-color had a ReDoS (GHSA-36jr-mh4h-2g58) below 3.1.0; the lockfile has 3.1.1. `pnpm audit --prod`: no known vulnerabilities.
- **Licence:** ISC for all, d3-ease BSD-3-Clause. Both allow a public site and repo and paid features.
- **Supply chain:** exact versions, all at least two weeks old: d3-zoom 3.0.1, d3-selection 3.0.1, and through them d3-drag 3.0.1, d3-transition 3.0.2, d3-interpolate 3.0.2, d3-color 3.1.1, d3-dispatch 3.0.2, d3-ease 3.0.2, d3-timer 3.0.2 (all 2026-11-03). Types (dev): @types/d3-zoom 3.0.9 (2026-09-29), @types/d3-selection 3.0.12 (2026-09-14, not 3.0.13 of 2026-11-24, which is under two weeks old), with @types/d3-interpolate 3.0.4 and @types/d3-color 3.1.3. No package has an install script; `allowBuilds` is unchanged (D10). Later updates follow D151.
- **Cost on the page:** d3-zoom and d3-selection with their dependencies, minified and bundled: 54.3 KB, 18.2 KB gzip. `KvkMapBody` loads the true-scale scene with `next/dynamic`, so the code reaches only the Insights page, and only when the flag is on. No telemetry, no network, no storage.
- **Fit:** client only, attached in an effect, so no server or hydration work. CSP: no `eval`, no inline script; it sets one style property through the CSSOM (`-webkit-tap-highlight-color`), which `style-src 'self' 'unsafe-inline'` allows anyway. React 19.3 and Next.js 16.4: it touches only the plot's own element and listeners, removed on unmount. The page's text, figures and lists are server-rendered as before; the plot stays aria-hidden. Types are clear and the docs are the d3 README.
- **Exit:** about 90 lines of our own drag, pinch and slop code stay in the square map until the flag goes on for good; then the old scene goes (point 3, below). Replacing d3-zoom later means writing those handlers again behind `gestureOf` and the camera, which stay ours.

**Point 3, simpler:** d3-zoom replaces hand-written pointer, pinch and wheel code with a maintained one, and adds wheel and trackpad zoom, which the square map lacks. As the review of 2026-11-29 said, it does not reduce the total custom code: grouping, labels, lists and the page-scroll rule stay ours.

**Coexistence:** while `kvk-map-a2` is off, the square map (`KvkMapScene.tsx`, its gestures and `markersOf`) and the true-scale map live side by side. When the owner turns the flag on for good, a follow-up PR on issue 928 removes the square scene, its gesture code and the flag.

**Still needed before the flag goes on (D172 point 4):** the product-strategy persona and an independent adversarial reviewer approve this decision; the issue-928 review asked for this reviewer before the package is relied on. Until then the flag stays off.

**Amendment 2026-11-30 (D172 point 4 reviews, issue 928): kept, with conditions.** A product-strategy persona approved with conditions. An independent adversarial reviewer tried to show that the platform would do, and concluded "keep with conditions".

- **The saving, plainly:** platform code (Pointer Events with a map of active pointers, a non-passive wheel listener, a pinch from two pointers, click suppression after a drag, `clampCam` as the limit) would take about 110–130 lines, much of it already in `KvkMapScene.tsx`. d3-zoom needs about 25 lines of glue (`asTransform`, `toTransform`/`fromTransform`, the behaviour's setup and the constrain adapter). The net custom code it removes is about 80–100 lines, for 18.2 KB gzip on one flagged page. It meets point 3, but narrowly. What it gets right that we would own: pinch anchored under the fingers, wheel zoom anchored at the pointer with a trackpad pinch grouped into one gesture, drags that leave the plot, the click after a drag, and interrupts.
- **Corrections to the text above:**
  - "One finger stays with the page" is true when a touch starts with one finger. When a pinch ends with one finger still down, d3-zoom keeps panning with that finger. This is usual map behaviour.
  - "A pen drag" holds for pens that send pointer and mouse events. On an iPad, Apple Pencil sends touch events, so it counts as one finger and scrolls the page.
  - `zoom()` is constructed during the server render too (`useState(() => zoom())`). It touches no browser globals then and attaches nothing, so this is harmless.
  - The CSSOM style property is not subject to `style-src`, so CSP plays no part in it.
- **Bug fixed with this amendment:** d3-zoom returns without cancelling a Ctrl or ⌘ wheel when the view is already at a zoom limit. Chrome and Firefox then zoom the whole page. `useView` now cancels every wheel event that `gestureOf` takes.
- **Conditions before the flag goes on:**
  - The owner tests a trackpad pinch in macOS Safari, which may send `gesture*` events that d3-zoom ignores.
  - The owner tests two-finger pan and pinch on a real iPhone (Safari) and a real Android phone (Chrome).
  - No other d3 module is added without a new decision.
  - Within one release of the flag going on for good, the square scene, `markersOf` and its gesture code are removed.
  - If Safari's pinch can't be handled within d3-zoom, the gestures are replaced with the platform code sketched above, behind `gestureOf` and the camera.

**Amendment 2026-11-30b (build agent, issue 1071): one finger moves the map in the expanded layer.** Expand (`app/(private)/_ui/MapExpand.tsx`) puts a true-scale map (the desk KvK map, the map planner) in a fixed layer over the whole window, with real fullscreen where the browser allows it. There is no page to scroll in that layer, so `gestureOf` also takes a one-finger touch there, and the plot's `touch-action` is `none` instead of `pan-y`. Outside the layer the rule above is unchanged: one finger and a plain wheel stay with the page. Double-tap zoom stays off in the layer too.

**Amendment 2026-11-30c (build agent, issue 928): eased moves without d3-transition.** Fit, a group's tap, Find, the castle's dial and Back on the true-scale maps glide to their view in 420 ms (`useView`'s `ease`, `KvkMapTrueScale.tsx`): our own `requestAnimationFrame` loop sets d3-zoom's transform on each frame, the centre along a line and the scale by equal ratios, so `clampCam` still holds every frame. A gesture stops it; with reduced motion it jumps at once. No d3 module is added: `d3-transition` stays only a dependency of d3-zoom, never imported.
