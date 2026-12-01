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
