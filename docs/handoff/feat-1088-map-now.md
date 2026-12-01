# feat/1088-map-now: the desk map shows members' places now; the KvK map moves to the debrief

Part of #1088. Built on 2026-11-30 from `origin/dev`. Behind `kvk-map-a2` (on in production); no new flag.

## Built
- **Two surfaces, one map** (owner's clarification of 2026-11-30):
  - Insights shows the **Now view** (`InsightsNowMap.tsx`, `NowMapBody.tsx`, `map-now-data.ts`) instead of the KvK map.
  - The **KvK map** (picker, readings, trail, older places) is on the KvK debrief, after the mud card, opened at the debrief's own KvK (`KvkDebrief.eventId`). Its links and live checks keep to the page it is on (`mapPage` in `kvk-map-card-data.ts`; the route reads the flag).
  - Both use one body, `MapShown` (`KvkMapBody.tsx`). Each caller passes only what differs: the KvK caller its pickers and live check, the Now caller its trail range.
  - An old `/insights?mapEvent=…` address redirects to the debrief.
  - With the flag off, nothing changes: Insights keeps the KvK map, and the debrief has none.
- **The Now read** (`lib/private/map-now.ts`):
  - The members of the newest daily roster, each with their history rows observed in the last 14 days (`historyBetween` in `lib/private/kvk-mud.ts`, the same `historyRows` as Fighting in the mud, own `union_id`, each row naming the own alliance).
  - The newest place is picked by `observed_at`.
  - A roster's x/y has no time of its own (D163 28g), so it is never drawn as current. A member with no history row is listed under the map with "alliance roster place X, Y, with no time".
  - Rows at one place in a row make one stop only when they name the same server.
  - Might and last seen come from the newest roster. Other alliances' centres come from `mapClusters`, as on the KvK map.
- **What it says:** "Places from {oldest} to {newest}" over the map, "Last known places, may be hours or days old", the foot's "Last known; may be hours or days old or on another server", "seen {date, time} ST" per place, and "same place as the last read" for a repeat. Nothing says live or stayed.
- **The trail:**
  - The range is 3, 7 or 14 days, 7 first; the newest place always stays.
  - One point per change of place, from a square.
  - Each place has a boxed tag with its time and its mud distance: the newest with a solid rule, older ones dotted, the older place shown dashed.
  - Tags go on the first free side of their place (right, left, above, below), inside the plot, covering no mark, name tag or other tag (`placeFollowTags`, `KvkMapFollowTags.tsx`). An older place's tag with no free side is left out, since the sheet lists every place.
  - The KvK map's trail gets the same tags, with each point's own history time (`trailOf` now returns `at`).
- **Older place:** the member's own engraved building at 40 % opacity on a dashed 3 × 3 ground of sheet paper (`GhostMark`, owner's request). The legend line in all four languages says so.
- **Find, and a name tapped in a list:** glide to the closest zoom ("Scale: 2 coordinates"), centred on the member (`foundAt`, owner's final word). The grouping-aware zoom and "pull the member out of its ring" versions were dropped at the owner's request; no code or test of them remains.
- **Debrief names choose on the map:** the thanks list and both roll-call lists render names as `MapPickName` (`MapPick.tsx`), one shared action: a page-local event by uid. The map (`useMapPick` in `KvkMapTrueScale.tsx`) scrolls into view and runs Find for that member, which shows the strip and the trail. This happens only while the map shows the debrief's own KvK. The roll call now carries uids (`KvkDebrief.rollCall`).
- **Copy:** 21 new `insights.now.*` keys and the changed `insights.map.legend.ghost`, in EN, PT-BR, FR and RU, through the translate-copy flow (translator agents limited to this worktree), spot-checked and stamped. RU `insights.now.seen` was fixed by hand (it repeated "ST").
- **Analytics:** `ws_kvk_map_used` gains `now_open` (no member, no place); tracking plan updated.

## Decisions
- **Roster places carry no time** (adversarial review): the issue said "daily roster x/y and history rows, whichever is newer", but D163 28g says a roster's `source_updated_at` is not a place's time. Only history rows are dated, and the roster place is shown undated for members with no history row. Recorded in D163 amendment 2026-11-30g.
- **The debrief map opens at the debrief's KvK**, and its picker still lets an officer open another KvK. Name taps work only while the debrief's KvK is shown.
- **Trail tags give way:** an older place's tag that would cover a mark is left out rather than drawn over it, because the sheet's list has every place.

## Deviations
- The issue said "Now is the default outside a KvK's window, KvK readings one tap away". The owner's later structure replaces that: the desk map is always Now, and the KvK map lives in the debrief. The Now card links to it.

## Verified
(filled in after the final checks)

## Open issues
- **e2e runs with `kvk-map-a2` off** (`e2e/env.ts` `LOCAL_FLAGS`), so `desk-insights` and `isolation` check the flag-off pages. The Now view and the debrief map are covered by unit tests on PGlite (own alliance only, history-dated) and by the screenshots, not by e2e. Turning the flag on in e2e needs the isolation scan's map surfaces updated (`/insights/debrief` moves from "elsewhere" to "maps").
- **Pre-existing, not changed:**
  - The member sheet says "Each time is when the tracker saw that place" (`words.times`) twice.
  - The X ruler's last number wraps at 360 px ("50/0").
  - The Find result chip stays under the field after a pick.
  - In `next dev`, Details opens and closes the sheet at once (React's double effects in development). In a production build it works.
- **Not built (reviewers' nice-to-haves):** fitting the view to the whole trail on a range change; arrowheads or step numbers on the trail; a "moved in the last N days" list.

## Next
- Owner's phone check of the Now view and of a debrief name tap.
- Follow-ups above.

**Docs corrected under "Docs stay true":** D163 amendment 2026-11-30g; `docs/analytics/tracking-plan.md` (`now_open`, and where `open` and `true_scale` come from).

What was missing from the task prompt? The structure (Now on Insights, the KvK map in the debrief) and the Find, debrief-name and older-place changes came in later messages. Also missing: whether a daily roster's place may be dated by the roster's time, which D163 28g forbids.

PR: (added by the orchestrator)
