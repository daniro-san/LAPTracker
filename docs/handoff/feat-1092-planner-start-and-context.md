# feat/1092-planner-start-and-context: start a plan from last known places, and other alliances as context

Closes #1092. Closes #1093. Built on 2026-12-01 from `origin/dev` after #1096 (the #1088 current-places read) merged. Behind `map-planner`; no new flag.

## Built
- **Start from last known places (#1092).**
  - The New plan form has a "Start" choice: Start empty (as before) or Start from last known places, with a hint under the second option.
  - The create route takes `from: "empty" | "places"` (default `empty`).
  - `lib/private/map-plan-start.ts` builds the spots from #1088's read, which is now split as `nowMembers` in `lib/private/map-now.ts`. The Now view uses the same function.
    - One spot per member of the newest roster, at their newest history place, kept for them.
    - Places are taken newest first, so when two places share tiles, the newer one is placed.
    - A member gets no spot, and is recorded with why, when they have no place in the 14 days (`none`), their newest place is on another server than their own (`away`; `NowStop` gains `homeSid` from the history row), or `canPlace` refuses the place (`spot`, `castle`, `city` or `off`).
  - The record is kept in `map_plans.start` (jsonb, migration `0106_map_plan_start`): the oldest and newest tracker time of the copied places, and who was not placed.
  - The editor shows two kinds of line above the map:
    - "Started from members' last known places, seen {from} to {to}. Later reads never change this plan."
    - "Not placed: {names} ({why})", one line per reason, leaving out anyone now kept in a spot, with "Place them by hand…" under it.
- **Other alliances (#1093).**
  - The plan view reads `mapClusters`, the desk map's read.
  - The "Other alliances" toggle sits beside Add spots and is on by default.
  - The layer (`MapPlanOthers.tsx`) draws A2's `Other` mark under the pieces, with "TAG · n" tags that are never a tap target.
  - The tag rule is the desk map's own, moved to `kvk-map-others.ts` as `withOthers`. The KvK and Now maps' `tagsOf` now call it, with no behaviour change. Spots stand in as marks with no lines, so a tag never covers a footprint.
  - `Others` ("Other alliances in view: …") is exported from `KvkMapTrueScale.tsx` and reused. A line gives the centres' tracker time.
- **PNG.** While the layer is on, each centre inside the picture is a dashed diamond with its "TAG · n". The tag is drawn only when it lies wholly on the map and covers no spot, the castle or another tag, and it is sized to the map's scale. One line under the list names every alliance with its time. With the layer off, nothing about other alliances is drawn.
- **The page sends the editor only `id`, `name`, `rev`, `spots` and `castle`** of the view, not the whole view. The e2e leak guard caught the raw cluster list being sent twice.
- **Copy:** 17 new `mapPlan.*` keys and a reworded `mapPlan.exportHint`, in EN, PT-BR, FR and RU.
  - They went through the translate-copy flow: translator agents limited to this worktree. The main checkout was checked clean afterwards.
  - Spot-checked and stamped.
  - `mapPlan.start.places` and the reworded `exportHint` were then fixed by hand in the three languages and stamped again.

## Decisions
- **"Start from last known places", not "current places".** The issue's wording suggests live positions, which D163 forbids. The places can be hours or days old. Flagged by the RU translator and kept by the review.
- **Newer wins on shared tiles; a place with no server named is placed.** A missing sid can't be told apart from home.
- **A plan's Fit is unchanged** (castle, mud and spots). Alliance centres outside the view are not pulled into Fit, so the plan never zooms out for context. They show when panned, and the PNG line names them all.
- **PNG hint (adversarial must-fix):** it now says that a plan started from last known places shows where those members were, next to their names. D176's amendment already allows this ("exported like any other").
- Recorded as a D176 amendment dated 2026-12-01.

## Deviations
- The option is worded as above, not "Start from current places".
- `lib/repo/full-answers.test.ts` approves the new `map_plans.start` jsonb column (uids, reasons, two times; no upstream answer).
- `e2e/fixtures/test.ts`: the leak guard's map exemption covers `/w/[slug]/plans/[id]`. That page now carries the other alliance's exact centre list, as Insights does. The newest roster's centre is matched exactly, and every other check still runs on that page.

## Verified
- `pnpm vitest related --run` on the 23 changed code files: all 541 test files ran. 1 failed (the jsonb approval list, fixed above); the rest passed.
- `heavy.sh pnpm check` on the review-fix commit: exit 0. 536 files and 3,678 tests passed (27 skipped); prettier, eslint, tsc and drift passed; i18n up to date (17 public, 3 desk).
- `heavy.sh` e2e `desk-map-plans.spec.ts` and `isolation.spec.ts`, phone and wide, on my own Postgres (port 54693, stopped after): 43 passed, exit 0.
  - The first two runs failed on the leak guard (b.x/b.y on `/plans/[id]`). That led to the page-props fix and the guard exemption above.
- **Deliberate breaks (9), each caught, each file restored to the same SHA-256:**
  - roster undated place used;
  - another server placed;
  - older place wins;
  - rules not checked;
  - the view leaks other alliances' raw rosters;
  - tags ignore spots;
  - the layer is a tap target;
  - toggle off at first;
  - PNG draws centres off its map.

  Two of these ("tags ignore spots", "PNG off map") were not caught at first. I tightened the tests and ran them again; both are caught now.
- **Screenshots** in `orchestrator-tools/design/planner-1092/` (`shoot.mjs`), from a temporary preview page with invented data that was never committed. The `next dev` server ran with e2e/env.ts's placeholder env.
  - 01: the form, at 360 and 1280, light and dark.
  - 02: started from places, others on, at Fit.
  - 03: one step closer.
  - 04: others off.
  - 05/06: the PNG with the layer on and off.
- **Five-reviewer gate:** designer APPROVE, game designer APPROVE, game artist APPROVE, war-lead APPROVE. Adversarial asked for CHANGES, with one must-fix (the PNG hint). I fixed it, plus three should-fixes: the PNG tag inside the map, kept off other tags and sized to the scale; the start lines moved above the map. I did not run a second round of the gate after these fixes.

## Open issues
- **Away KvK week (game designer):** when the alliance is attacking on another server, most members are "on another server" and the plan starts nearly empty. Nothing says so beyond the per-reason line. A summary line, or allowing an away plan to copy away places, is a follow-up.
- **"On the same tiles as a newer place"** doesn't name whose place (war-lead).
- **An alliance centre outside Fit** is visible only after panning, and in the PNG line.
- **The "never a tap target" test** checks the layer's markup (`pointer-events-none`), not a real tap. The e2e doesn't tap a centre.
- **The PNG as a whole is still flat** (pre-existing, game artist).
- **Not checked:** a real phone, WebKit, real data.

## Next
- Owner's phone check: make a plan from last known places during a home week, and check that the other alliances' tags are readable at 360 px.
- The follow-ups above.

**Docs corrected under "Docs stay true":** D176 amendment 2026-12-01 (replaces phase 1's "no member's last known place … on a plan").

What was missing from the task prompt? Whether the option may say "current" (D163 says last known), and what a KvK plan made while away should do with away places.

PR: (added by the orchestrator)
