## D176 — The desk's map plans: one current version per plan, desk only, PNG made in the browser (2026-11-30, owner answers on issue 1029; build agent, phase 1)

Why: alliances place their sanctuaries in a connected grid, and today officers arrange it by hand in chat. The owner answered on issue 1029 (2026-11-30): every desk user sees plans; a plan is saved with no history and can be exported as PNG to post in the game; a plan has a type (day-to-day, KvK; more later); a public war-room sketch planner is later and separate.

**What a plan is.** `map_plans` (migration `0101_map_plans`): the workspace, a type (`day` or `kvk`; a new type is a new value in the check and in `MAP_PLAN_KINDS`), a name, and its spots as `items` jsonb `[{x, y, uid}]`. A spot is a 3 × 3 footprint (`PLACE_TILES`) centred on a tile of the 1–1000 grid: a plan places members' territories, which are 3 × 3 (coordinator, 2026-11-30). The 13 × 13 size the owner gave is that of the alliance cities, the 86 siege cities, which are not placed in a plan; they will be a separate read-only layer later. It is free (`uid` null) or kept for one member of the own alliance's newest roster. No two spots overlap, a member is kept in one spot at most, and a plan holds at most 200 spots. `lib/private/map-plan-rules.ts` is the one rule for the editor and the route. `rev` makes a save over an old version a 409, as in D161. Who made the plan and who saved it last, and when, are kept; nothing else.

**No history.** A save replaces the spots. A delete is the one soft delete with the officer's Undo (D123). The exported PNG is the record officers post. History can be added later if officers ask for it.

**Who sees it.** Every officer of the workspace sees and edits every plan, behind requireWorkspace and the Insights switch (D126), on `/w/[slug]/plans`. Members do not see plans in phase 1. Their read-only view with their own spot is a later step on issue 1029.

**Privacy (D71, D163).**

- The spots are coordinates officers place, not roster fields. A kept spot names a member of the own alliance by uid, and the desk shows their public name next to it, which D163 allows on the desk for the own alliance.
- A save that keeps a spot for a uid not on the newest roster is refused. A member who left shows as a free spot.
- No plan read touches `raw_json`. No member's last known place is shown on, or exported from, a plan in phase 1.
- Plans are read and written by `workspace_id` only: another workspace's officer gets 404.
- No plan, name or spot goes to logs (errors leave as codes through `privately`), analytics (`ws_action` `map_plan` carries the action only, and the editor is inside `ph-no-capture`), Discord, AI or a shared cache.
- Plans are in the workspace's own download (D125) and are deleted with the workspace.

**The PNG (D172 comparison).** The officer's browser makes it at their tap, with the platform's Canvas 2D and `canvas.toBlob`, and saves it through a download link; nothing is sent anywhere. It draws the plan's name and type, the castle with its turrets, each spot at true scale with its number, and the numbered list of coordinates and who each spot is kept for. DOM-capture libraries (html-to-image, modern-screenshot: MIT, maintained) would copy the screen, controls included, and need fonts inlined. The export draws its own picture, so they bring nothing here. No dependency is added.

**Behind a flag.** `map-planner` (D91), off by default. With it off, the pages are 404, the route answers 404 to an officer, and Insights shows no link.

**Amendment 2026-11-30b (owner's feedback, issue 1076): spots follow the game's placement rules.** The owner, 2026-11-30: the planner let officers put one spot on top of another and in places the game does not allow. `canPlace` in `lib/private/map-plan-rules.ts` is now the one rule, for the editor and the save route (`blockedSpots` in the route's input check). A spot's whole 3 × 3 footprint must be:

- on the 1–1000 grid;
- off the castle's square with its turrets, tiles 490–510 on both axes (from `CASTLE_ZONE`);
- off every 13 × 13 city. The 86 cities are `CITIES` in `config/kvk-cities.ts`, from the game's City List on issue 1029. Holders are not stored. The cities stand in the same places on every server (the owner: regions and buffs are the same everywhere), so the list holds for a KvK away too;
- off every other spot. Touching is allowed; one shared tile is not.

The mud is allowed. Members' last known places do not block a spot, as none are in a plan. The cities are no longer "a separate layer later": the planner draws them on its sheet, engraved as walled towns by the castle's own engraver, so the officer sees where no spot can go. The editor never makes a spot the game refuses: a tap, nudge or typed place that breaks a rule changes nothing and shows the footprint in red with its reason. "Add a spot next to it" takes the nearest free tile. A plan saved before this rule opens with its blocked spots marked, and it can be neither saved nor exported as PNG until they are moved; such a spot may be moved anywhere, so it can leave its blocked place one tile at a time.

**Amendment 2026-12-01 (owner's requests, issues 1092 and 1093): a plan may start from members' last known places, and shows other alliances' centres as context.** This replaces phase 1's "No member's last known place is shown on, or exported from, a plan" for a plan an officer starts that way.

- **Start from last known places.** "New plan" offers Start empty (as before) or Start from last known places. The second copies, once, each member of the newest roster at their newest last known place from the desk map's own read (`nowMembers` in `lib/private/map-now.ts`, issue 1088: the own alliance's history rows of the last 14 days, by the tracker's `observed_at`; the roster's undated place is never used, D163 amendment 2026-11-30g), as a spot kept for them. The option says "last known", not "current": the places can be hours or days old (D163).
- **Never forced.** A member with no place in those 14 days, whose newest place is on another server than their own, or whose place breaks the placement rules (`canPlace`; when two places share tiles, the newer one is placed) gets no spot. The plan stores who and why in `map_plans.start` (migration `0106_map_plan_start`), with the copied places' oldest and newest tracker time. The editor says "Started from members' last known places, seen {from} to {to}" and "Not placed: {names} ({why})" for whoever is not yet kept in a spot, so officers place them by hand. A place with no server named is placed.
- **A copy.** After that it is an ordinary plan: moving a spot never moves a member, and later reads never change it. The copied places are spots like any other, so they are saved, exported and deleted with the plan, and are in the workspace's download (D125). Desk only, own alliance only, as D163 allows positions on the desk.
- **Other alliances as context.** The planner's "Other alliances" toggle, on at first, shows each tracked alliance's centre and size with the desk map's own read (`mapClusters`: the mean of their members' places, averaged in the database, from at least `MIN_PLACED` places) and its marks (`withOthers` in `kvk-map-others.ts`, shared with the desk's maps: the tag never covers a spot, falls back to the tag alone, then to "Other alliances in view"), with the rosters' newest time. Never one of their members (D163; owner, 2026-12-01). The centres are drawn under the spots, are never a tap target and never block a spot. The PNG draws them, with "TAG · n" and one line naming all with their time, only while the toggle is on.

**Amendment 2026-12-01b (owner's phone feedback, issue 1113): pieces drawn like the desk map, dragged on the map, and Add member.** This updates the amendment above's "so officers place them by hand": Add member now places them.

- **Pieces look like the desk map's members.** A spot kept for a member is the desk map's engraved building with a boxed name tag; a free spot is a dashed empty plot with its number; spots too close to tap apart at a zoom are the desk map's numbered rings, and a tap on a ring glides in. Up close (a footprint 36 px or wider) every spot stands as a building on its 3 × 3 ground, and from 60 px every name sits at the foot of its own ground, cut to its width. Below that, the desk map's tag rule holds: a name with no room is left out until a closer zoom; the selected piece always shows its name. One layout: `map-plan-marks.ts` reuses the desk map's grouping (`marksOf`), its drawings (`Building`, `Rings`, `ChosenRing`) and its tag rule (`withOthers`). The list of spots as text stays under the map, closed at first.
- **Drag on the map.** A mouse drags any piece; a finger drags the selected piece (tap it first), so one finger elsewhere still scrolls the page. While dragged, the footprint shows green with "Let go to move it here" or red with the reason, from `canPlace`; letting go on green is the same move as a tap or a nudge, on red the piece stays. A dashed outline marks the old place. The tap-twice move, the X and Y fields and the arrow nudges stay. The drag uses the platform's Pointer Events (D172: weighed against dnd-kit, @use-gesture/react and d3-drag, none of them a dependency yet; one handle and one press-move-release gesture need no library, and the drag code is one file of about 150 lines). d3-zoom leaves a press on a piece that drags it alone (`data-drag`).
- **Add member.** It lists the newest roster's members kept in no spot, A to Z, with a filter above 8. A pick keeps them in a new spot on the free tile nearest the middle of the view (`canPlace`), selected and ready to drag. Own alliance only, desk only (D163).

**Amendment 2026-12-01c (issue 1118, the #1113 follow-ups): stable spot numbers, edge pan, the engraved PNG.** This updates phase 1's `items` shape and its PNG paragraph.

- **A spot keeps its number for the life of the plan.** Each spot in `items` now carries `n`: `[{x, y, uid, n}]`. Moving a spot never renumbers the others. A new spot takes the number after the highest. A removed spot leaves a gap. "Renumber spots" closes the gaps and keeps the order; it shows only while there are gaps, with a line naming the unused numbers and saying that numbers already given in orders change. The save route refuses two spots with one number. There is no migration. A plan stored before this change has spots with no `n`, and so may a plan written by the old code during a deploy. `mapPlanView` numbers such a plan in reading order (`numbered` in `map-plan-rules.ts`), the order it showed before, and the next save stores those numbers. A plan started from places is numbered in reading order.
- **Numbers on the map and in the PNG.** Up close (a footprint 36 px or wider), each kept spot's number sits in its ground's top-left corner. A free spot already shows its number. The list of spots and the PNG's list read in number order.
- **The engraved PNG (D172 comparison).** The PNG draws each kept spot as the desk map's engraved building, with a large boxed number and the member's name at the foot of its ground. It draws the castle and turrets with the map's engravings, on the map's sheet colour. One recipe, `layersOf` in `KvkMapEngraved.tsx`, gives each engraving layer's path and colour token. The map's SVG and the PNG's Canvas 2D both read it; the PNG paints the same path data with `Path2D`. Options weighed:
  - Serialise the map's SVG to an image and draw it on the canvas. This needs a computed-style inliner for the Tailwind classes, an asynchronous image load, and still canvas text for the names.
  - html-to-image or modern-screenshot. Both are dependencies, and both copy the screen with its controls (already rejected above).
  - canvg. A dependency, with the same class problem.

  No dependency is added.

- **Edge pan and a second finger.** While a dragged piece is held within 40 px of the plot's edge, the map pans that way. The pan starts at a fifth of its speed and reaches 8 px a frame after about 0.8 s. A second pointer pressed on the plot during a drag cancels it, with no move and no tap, and brings the map back to where the drag began. A second finger never starts a drag.
- **One castle size.** `CASTLE_SQUARE` and `CASTLE_HALF` in `map-plan-rules.ts` are the one source for the rules, the planner's no-go wash, the true-scale map and the PNG (#1005's follow-up).

**Amendment 2026-12-01d (panel decision, issue 1099): Start from last known places copies one server.** This replaces the 2026-12-01 amendment's "whose newest place is on another server than their own": on an away week most members' newest places are on the other server, so that rule left nearly everyone out.

- **One server per plan, never mixed.** The start picks one server, in this order:
  1. On a KvK plan, the server the owner set for the next KvK (D174's `events.fought_on_server`, through `foughtEvents`), when that KvK's row exists and has one. The field is only read; nothing is inferred or written back to it, so D174's "never inferred" holds. A day-to-day plan never reads it.
  2. Otherwise, the server named by most of the newest roster's members' newest last known places (the newest stop of `nowMembers`). Each member counts once, so one row's server is never trusted alone (spike 950: a row's server can flip within minutes).
  3. When two or more servers tie at the top, or no newest place names a server, nothing is guessed: the form lists the tied servers with their members, or offers "Start and list everyone", and the officer's pick is sent as `server` (a number among those offered, or `"none"` only when none is named). The route answers `{ok, choose}` and makes no plan until then.
- **Who is placed.** A member whose newest place names another server is listed "on another server". A place with no server named is still placed, as before.
- **Said on the page.** The form's hint states the rule. `map_plans.start` gains `server` and `by` (`set`, `most` or `chosen`; jsonb, no migration), and the plan says "Copied server {server} only:" with the reason. A plan started before this has neither and reads as before.

**Amendment 2026-12-02 (issue 1135, the #1118 follow-ups): a per-plan spot counter, deploy-safe.** This replaces the 2026-12-01c amendment's "A new spot takes the number after the highest" and its "There is no migration".

- **The counter.** `map_plans.top_number` (integer, nullable; migration 0108) holds the highest spot number the plan has given. A new spot takes the next one, so removing a spot, the highest included, never lets its number be given again. Renumber closes the gaps and lowers the counter to the number of spots; it is the one step that lowers it. The unused-numbers line now also names unused numbers above the highest spot (remove 24 of 24: "Not in use: 24"), because Renumber is what lets 24 be given again.
- **Read.** The counter is `topNumber` in `lib/private/map-plan-rules.ts`: the stored value, but never below the highest `n` in `items`. A plan saved before the counter has `top_number` null and reads as its highest spot. `mapPlanView` gives it to the editor as `top`.
- **Write.** The editor sends `top` with each save, and the route stores it, raised to the highest `n` if lower. The save over `rev` means the editor's `top` started from the stored one, so only Renumber lowers it. A save with no `top` (a page from before this) stores `greatest(coalesce(top_number, 0), highest n)`: it only raises the counter.
- **Why a column, and why this is deploy-safe.** #1118 avoided a migration because the build runs `db:migrate` before the new code serves, so the old code writes during the deploy. The choices were:
  - a nullable column the old code never names;
  - a field inside `items` (it is a JSON array, so this would mean changing its shape, which the old code reads and writes whole);
  - a field inside `start` (it is null for a plan started empty, and means something else).

  The column is the simplest. Adding a nullable column with no default is a catalogue-only change, and the old code's Drizzle selects, inserts and updates name their columns, so they neither read nor clear it. While the old code still serves, a save leaves `top_number` as it was and only changes `items` and `rev`. The next read takes the higher of the two, so the counter is never below a number in use. A rollback to the old code also ignores the column. What the old code cannot do is keep a removed highest number from being given again in its own editor; that ends when the new page loads.

- **An outdated page says so.** The route reads the editor's own rules (`mapPlanInput`), so a save it can't parse (`bad_request`) comes from a page older than the app, such as a tab left open over a deploy. The editor now says "This page is out of date: the app was updated after it opened, so it can't save. Reload the page and make your changes again." Pages from before this change still show their generic error.
- **The unused-numbers line** names ten numbers at most, then "and {n} more".

**Amendment 2026-12-03 (owner's feedback on the PNG: "impossible to use in the game"): the PNG is made for a member on a phone in Discord.** This replaces phase 1's PNG paragraph on what the picture frames, the 2026-12-01c amendment's PNG layout, and the last sentence of "Other alliances as context". The engraving recipe and the D172 comparison stand: still Canvas 2D, no dependency.

- **Its job.** A member opens the picture in Discord on a phone, finds their name or number, and goes to that X, Y in the game. The officer posts it.
- **It frames the formation, never the whole plan.** Spots whose centres are within 15 tiles of each other on both axes form a group (`map-plan-sheets.ts`). While a group of more than three spots exists, the smaller groups are far spots: listed on part 1 with number, name and X, Y, never drawn, so one far spot never shrinks the formation. With no such group, every group gets its own parts. The rule does not depend on the spots' order.
- **Sized to read on a phone.** Pictures are 1080 px wide. A group is cut along whole columns and rows of spots into parts:
  - at least 36 px a tile, so a spot is at least 108 px and a name tag at least 20 px;
  - a map of at most 940 × 1100 px;
  - at most 32 spots a part;
  - as few parts as that allows and, among those cuts, the one with the least empty ground.

  Every spot number is at least 30 px. A big plan saves as several PNGs, `map-plan-<id>-part-1-of-N.png`. When one export makes more than 10, the editor says Discord takes 10 a message.

- **What a part shows, engraved as the A2 desk map.**
  - The head: the title; "Part n of N" with where the name list is; when the castle's middle is off the part, a bold arrow its way (X across, Y up) with "Castle X 500, Y 500 · about N tiles away", measured from the part's middle (on its own row when it doesn't fit beside the part line); one line saying X, Y is a spot's middle tile and the game shows the map turned; a double rule.
  - The map: a double-ruled frame, a ruled band with a tick and the X of each column on top and the Y of each row on the left, open ground lightly hatched, the castle and turrets where they fall on the part, kept spots as tinted plots with a hairline edge, "+" where plots meet, each number in a double ring with the building beside it and the name tag at the foot, free spots dashed with a centred number, and a neighbouring part's spots as plain ground.
  - Under the map: the part's spots by number (number, whole name wrapped and never cut, X, Y) in two columns. On part 1: the far spots and "Where the parts are", a small map of every part with the castle.
  - A footer rule with the title and "Part n of N".
- **Find your name.** A plan with more than 24 kept spots ends with its names in alphabetical order: name, number, X, Y. Leading symbols are left out of the sort and numbers sort as numbers. A line marks where the first alphabet ends. When the names take several pictures, each head gives its range of names, and every map part says which parts they are.
- **The game's view.** The game shows its map as a diamond; nothing about that view is measured beyond the turret names, so the picture stays north-up like the desk map and says to go by X and Y.
- **Other alliances are not in the picture**, neither on the map nor as a line. They stay on the planner's map as context. The `mapPlan.png.others` copy is removed.
