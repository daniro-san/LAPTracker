# feat/1029-map-planner — the desk's map planner, phase 1, behind the flag `map-planner`

Part of #1029. Built on 2026-11-30 from `origin/dev` at 24be817b (A2, #1042).

## Plan (written before the code)

**Slice.** Officers create, open, edit, rename, delete (with Undo) and export as PNG a plan of each type. A plan places spots: a 3 × 3 footprint at a coordinate, free or reserved for one member. Not in this PR: the members' read-only view on the board, members' last known places under the plan, the region overlay, and a gap or "out of line" hint. They are listed under Next.

**Data model** (one migration, `map_plans`):
- `id`, `workspace_id` (cascade on workspace delete), `kind` (`day` or `kvk`, a text column with a check, so a later type is one migration), `name` (1–60 characters).
- `items` jsonb: `[{ x, y, uid }]`. `x` and `y` are integers on the 1–1000 grid; `uid` is a member of the newest roster or null (a free spot). At most 200 spots. No two footprints overlap.
- `rev` for the 409 check (as `kvk_plans`). `created_by`, `created_at`, `updated_by`, `updated_at` (workspace users, set null when one is removed).
- `create_request_id` (unique per workspace), so a double tap makes one plan (D100).
- `deleted_at`, `deleted_by`, `delete_request_id`: the one soft delete (D123) with the officer's Undo. No history: a save replaces the items.
- Listed in `WORKSPACE_TABLES` (D125): in the workspace's own download, removed with the workspace.

**Routes** (all behind `requireWorkspace`, the Insights switch (D126) and the flag; with the flag off the pages are 404 and the route answers 404):
- `/w/[slug]/plans`: the plans, newest change first, each with its type, spot count and "last edited by and when"; a form to make one (name, type).
- `/w/[slug]/plans/[id]`: the editor.
- `POST /api/w/[slug]/map-plans`: `create`, `save` (name and spots over `rev`; 409 stale), `delete` and `undo` under a request id. Same origin and JSON; errors leave as codes (`privately`).
- Insights links to the plans while the flag is on.

**Editing at 360 px** (touch-first, nothing hover-only, every target 44 px or more):
- The map is A2's: `useView` (d3-zoom, `clampCam`, Fit), `CastleGround`, `Footprint`. One finger scrolls the page, two fingers pan and pinch, as on Insights.
- "Add spots" is a toggle button. While it is on, a tap on the map places a spot at the tapped tile; a tap that would overlap another spot says so and places nothing.
- A tap on a spot selects it. Under the map, the selected spot's card: X and Y fields, four nudge buttons (one tile each), a member picker (the roster, by name; "Free spot") and Remove.
- Under that, every spot as text (coordinate and member, or "Free"), each a 44 px button that selects it: the map's content as real text (D68).
- Name, type, Save (with "Saved" and the 409 line), Export PNG, Delete with Undo.

**PNG export (D172 comparison):**
- Platform: Canvas 2D draws the grid's part in view, the castle and the spots with their coordinate and name; `canvas.toBlob` makes the PNG and an `<a download>` saves it. No dependency, nothing leaves the browser.
- `html-to-image` / `modern-screenshot` (MIT, maintained) rasterise the DOM. They would copy the screen, including the members' places and controls, and fonts need inlining. Not needed: the export draws its own picture.
- Choice: the platform. No new dependency, so no D172 dependency decision.

**Privacy:**
- D163 lets the desk read, store, show and export x/y and names for the own alliance. A plan's spots are coordinates officers type, and a reserved spot names a member of the own alliance's newest roster. A save with a uid not on that roster is refused.
- Plans stay in the workspace: every read and write is by `workspace_id`; another workspace's officer gets 404. No plan, name or coordinate goes to logs, analytics (the action event is feature and action only), Discord, AI or a shared cache. The editor is inside `ph-no-capture`.
- The PNG is made in the officer's browser at their request, to post in the game (owner, #1029). It holds only the plan's spots, names and the castle, never a member's last known place.
- New decision D176 records this.

## Built
- **Flag:** `map-planner` in `lib/flags.ts` (D91), off by default. Off: both pages are 404, the route answers 404 to an officer (after the session check, so D105's 401 comes first), and Insights shows no link.
- **Migration `drizzle/0101_map_plans.sql`:** table `map_plans` (`lib/schema-map-plans.ts`), as planned. It is in `WORKSPACE_TABLES` (download file `map-plans.csv`, and `map-plans-deleted.csv` for deleted plans; removed with the workspace). `map_plans.items` is on the approved jsonb list.
- **Rules (`lib/private/map-plan-rules.ts`, no database):** the plan types, name length 60, at most 200 spots, `overlaps` and `overlapping`, and the route's zod input. The editor and the route both use them.
- **Reads and writes:** `lib/repo/map-plans.ts`, `lib/private/map-plan.ts` (list, editor view, create, save, delete/undo). The castle is `CASTLE` from `config/kvk-map.ts`: PR #1049 makes it fixed on every server, so plans do not read the workspace's saved castle point.
- **Route `POST /api/w/[slug]/map-plans`:** `create`, `save`, `delete`, `undo`. Analytics: `ws_action` `map_plan` with `create`, `save`, `delete`, `undo_delete`, and nothing else.
- **Pages:** `/w/[slug]/plans` (list, New plan, "Plan deleted." with Undo) and `/w/[slug]/plans/[id]` (editor, wide frame). Insights links to the plans while the flag is on.
- **Editor (`MapPlanEditor.tsx`, `MapPlanSpots.tsx`, `MapPlanMap.tsx`, `map-plan-edit.ts`):**
  - The map is A2's d3-zoom view (`useView`), `PLOT`, `GridGround`, `CastleGround`, `Chosen` and `BUTTON_LOOK`.
  - Spots are 3 × 3 footprints (`PLACE_TILES`). Kept spots are filled plum and free ones are outlined. A spot shows its number once it is 16 px or wider.
  - "Add spots" is a toggle, on for an empty plan. A tap places a spot on the tapped tile, or selects the spot under it. Overlap and a full plan are refused with a status line.
  - The spot card has X and Y fields, four one-tile nudges, "Kept for" (a select of the newest roster; a member kept elsewhere shows that spot's number, and picking them moves them), "Add a spot next to it" (3 tiles to the right) and Remove.
  - The list shows every spot in reading order as 44 px buttons. Picking a spot that is off the plot brings it into view at the same zoom.
  - Save sends `rev` and shows "Unsaved changes." or "Saved.", with lines for stale, invalid, failed and signed out. Delete uses the shared DeleteButton, then the list with Undo.
- **PNG (`map-plan-png.ts`):** Canvas 2D, 1200 px wide. It draws the title (name · type), the castle with its turrets, the numbered spots and the numbered list (coordinate · name or Free). The map part is at most 1600 px tall. Colours come from the page's theme, resolved through a probe element.
- **Words:** `lib/private/dictionary.map-plan.ts` in EN, PT-BR and FR, plus the download file's line in `dictionary.data.ts`. Russian (a desk language since #1051) through the translate-copy skill's `ru` translator, in `dictionary.ru.ts`, with three glossary rows (spot, Kept for, Free) and its stamps; Sanctuary stays English, as the glossary says.
- **Small edits to A2's files** (another agent is working on `feat/928-a2-finish`):
  - `kvk-map-true-scale.ts`: the `Framed` type for `fitOf`.
  - `KvkMapTrueScale.tsx`: exports `useView` (typed `Framed`) and `PLOT`, and uses `GridGround`.
  - `KvkMapArt.tsx`: `GridGround`, moved out of `Ground`.
  - `KvkMapControls.tsx`: exports `BUTTON_LOOK`.
  - No behaviour change.

## Decisions
- D176 (new): what a plan is, no history, desk only, the privacy rules and the PNG choice (platform, no dependency).

## Deviations
- **Members' board view not built.** #1029 asks for members to see plans read-only on the board, with their own spot highlighted. The task named the smallest slice: create, place, save, view, export.
- **No members' last known places under the plan.** That would be a new read of x/y from daily rosters, so it needs its own privacy review.
- **The plan's type is set when it is made.** The editor shows it but cannot change it.
- **The castle is not labelled in the PNG,** and the planner's plot has no castle arrow when the castle is off view (A2 has one).
- **Spots stay 3 × 3** (coordinator, 2026-11-30): a plan places members' territories, which are 3 × 3. The owner's 13 × 13 is the size of the alliance cities (the 86 siege cities), a separate read-only layer later. Recorded in D176.
- **Members are kept through a native `select`,** not a searchable sheet like the KvK plan's.

## Verified
- New tests, 13 in total:
  - `map-plan-edit.test.ts` (5): placing, overlap refused, tap selection, one spot per member, reading order.
  - `lib/private/map-plan.test.ts` (2): the view frees a spot whose member left and holds no private marker; another workspace gets neither the plan nor a list line.
  - The route test (6): one plan per request id, the stale save, roster and overlap refusals, delete and Undo, another workspace's officer and a member refused, and the flag off.
- Existing tests updated:
  - `member-session.test.ts`: a fixture for the new route.
  - `data-export/route.test.ts`: `map-plans` and `map-plans-deleted`.
  - `full-answers.test.ts`: `map_plans.items`.
  - The seed helper gets a map plan row.
- Four deliberate breaks, each caught and restored with the hash checked:
  - no workspace filter on one plan: 2 tests failed;
  - no roster check: 1 failed;
  - overlap within 1 tile instead of 3: 2 failed;
  - flag check removed: 1 failed.
- `pnpm vitest related --run` on the changed files ran all 528 files. The 10 failures it found were the registry and fixture tests listed above, now fixed.
- New e2e spec `e2e/desk-map-plans.spec.ts`. `e2e/env.ts` turns `map-planner` on.
  - The production build on a private Postgres 18 cluster passed 10 of 10 runs (`--repeat-each=5`, phone and wide), with the privacy guards on.
  - `desk-insights.spec.ts` also passed with the flag on.
- Screenshots (temporary spec, not committed), invented seed with 15 spots, in `/private/tmp/claude-502/-Users-danilordasilva-orca-workspaces-LAPTracker-unicornfish/565c8119-ac78-4657-a706-6d8b337e03fe/scratchpad/shots/`: `editor-`, `list-` and `export-` × `phone`/`wide` × `light`/`dark`.

## Open issues
- **Migration number:** `0101_map_plans`, regenerated with `pnpm db:generate` on top of #1051's `0100_desk_language_ru` (idx 101). If another migration merges first, regenerate it the same way.
- **Keyboard only:** without a pointer, the first spot cannot be placed (later spots can, with "Add a spot next to it"). An "Add a spot at X, Y" form would close this.
- **A2 overlap:** if `feat/928-a2-finish` changes `useView`, `Ground`, `fitOf` or the plot class, this PR rebases onto it. The edits here are exports only.

## Next
- Members see plans read-only on the board, with their own spot highlighted (#1029 build order step 2).
- Members' last known places as a layer under the plan (privacy review first).
- The alliance cities (86 siege cities, 13 × 13) as a separate read-only layer.
- Region and buff overlays, once the tiles each region covers are marked from the game.
- The castle arrow on the planner's plot, a castle label in the PNG, and a searchable member picker.
- The public war-room sketch planner (later, its own design pass).

Docs corrected under "Docs stay true": `docs/ARCHITECTURE.md` (Map plans row), `docs/analytics/tracking-plan.md` (`map_plan` row and changelog), `docs/decisions/README.md` (D176).

What was missing from the task prompt? That a plan places members' 3 × 3 territories, not the 13 × 13 alliance cities (answered by the coordinator during the work), and where the planner sits in the desk's navigation once the flag is on.

PR: (added by the orchestrator)
