# feat/1044-member-trail — follow a member across readings on the desk KvK map

Closes #1044. Cut on 2026-11-30 from `origin/dev` (5a90be79). Everything here is behind the flag `kvk-map-a2`, on the true-scale desk map only. With the flag off, the desk map is unchanged.

## Built
- **Where the code is:** the new map parts are in `app/(private)/_ui/KvkMapFollow.tsx` (`useFollow`, `FollowLayer`, `FollowLine`, `Followed`). `KvkMapTrueScale.tsx` only wires them in, and `useView` is unchanged. The member timeline (its context, `useTimeline`, `SharedTimeline`, `MemberTimeline`) moved from `KvkMapControls.tsx` to `KvkMapTimeline.tsx` to keep both files under the 400-line limit.
- **Keep the selection.** The readout's chosen member was already followed by uid from reading to reading. It now also stays in view: on a reading change, a view that is not Fit moves at the same zoom so the member's new place is inside Fit's margin (`keptInView` in `kvk-map-true-scale.ts`, run by `useFollow`). A view at Fit stays at Fit, as before.
- **Trail.** For the chosen member, a faint line through their places at this KvK's readings up to the one shown, a dot per reading, a 7 px square at the first point and a ring at the reading shown (`Trail` in `KvkMapFollow.tsx`). On screen only, inside `ph-no-capture`.
  - The trail comes from the existing timeline answer (`POST /api/w/[slug]/insights/kvk-map`), which now also returns `trail`.
  - A reading's point is the member's newest history row in that sample's 15 minutes, the row the mud counts use (`trailOf` in `lib/private/kvk-mud.ts`, on `memberHistory`'s rows). A Start, an End or a sample with no row has no point.
  - The map asks for the timeline 300 ms after a choice rests (stepping through names with ‹ › asks for none on the way), and the member sheet uses that same answer (`SharedTimeline`), so a tap still costs one request.
- **Distance in words.** At true scale the readout line reads "Last known place: X 468, Y 471 · In the mud" or "· 33 tiles from the mud", and "· same place as the last reading" when the place equals the one at the reading before. The words are never "stood still" or "did not move".
  - One rule: `tilesFromMud` in `lib/kvk-mud.ts` is the distance to the nearest castle-zone point past `MUD_TILES`. `inTheMud` is now `tilesFromMud(p) === 0`, and `mudWords` writes it.
  - `repeated` is added to the through member (`throughOf`) and carried to the map member.
- **Older place.** `GhostPlace` (`app/(private)/_ui/GhostPlace.tsx`) is one shared component. A caller passes only `{ x, y, time }`. The map round it provides `GhostContext` (what a tap does, and the words) and draws `GhostMark` and `GhostLine`. Without a host, the caller writes the place as plain text.
  - In the member sheet's "Last known places" list, each place with a tracker time is now a 44 px button, with a line saying a place can be tapped.
  - A tap closes the sheet. The map then draws that place see-through with a dashed outline, tagged "12:17 ST · 33 tiles from the mud". Above the plot it shows "Place at 12:17 ST, not where they are now · 33 tiles from the mud" and a "Hide older place" button.
  - The view moves so the older place and the member's newest place are both on the plot. The newest place stays solid.
  - The older place goes away when another member is chosen.
- **Legend:** two rows at true scale, one for the trail and one for the older place.
- **Copy:** 10 desk keys in EN, PT-BR, FR and RU, translated with the translate-copy flow (`pnpm i18n:todo`, translator agents, `pnpm i18n:stamp`). French glossary row added: "older place → ancien lieu".

## Decisions
- D163 amendment 2026-11-30d (owner, issue 1044): for the true-scale desk map with the flag on, this replaces 28f's "no path" and "nothing labels by how near the castle", and the issue-972 amendment's "no castle, distance, line, path". It records the rules above.

## Deviations
- **Trail source:** the trail uses player-history rows (as the issue's Data line and the task say). The moving mark uses the alliance reading's place, as before. The two can differ at one reading. The legend says the trail is from player history.
- **Label on the plot:** the older place's on-plot tag is short ("{time} ST" and the mud line), drawn under its mark. The full "Place at {time} ST, not where they are now" stands in the line above the plot, because a full sentence on the plot would cover other marks at 360 px. The tag does not go through the label placer (`labelsOf`), so it can overlap a member's label.
- **Alliance-reading places without a tracker time** are not buttons, because they have no tracker time to label (28g).
- **Where the button appears:** only in the KvK map sheet's places list, the one desk list that writes a member's older places with their times. The readout and the sheet's "Last known place" row show the newest place, which is already solid.

## Verified
- `pnpm vitest related --run` on the changed files: 145 files, 1,077 tests passed (after the last change).
- `pnpm check` via `heavy.sh` on fa1eb016: exit 0 (524 test files, 3,573 tests passed, 27 skipped; drift clean; i18n: 17 public and 3 desk languages up to date). The first full run caught the D71 roster-field guard on a quoted `"x"` in `KvkMapFollow.tsx`, fixed in fa1eb016.
- New tests, on invented data, one per rule:
  - `kvk-map-true-scale.test.ts`: keep in view (one place at the same zoom; two places framed); trail drawn only up to the reading shown, with square, dots and ring; older place drawn dashed with its line while the member's mark stays; a written place is a 44 px button only under a host.
  - `lib/private/kvk-mud.test.ts`: the mud distance words at D, D + 1 and far; `trailOf` (newest row per slot, no point at Start, End or an empty sample); privacy on PGlite: a row naming another alliance, and another alliance's read of the same uid, never reach the trail.
  - `InsightsKvkMap.test.ts`: readout line with the distance and "same place as the last reading", none without a previous reading or with no place.
  - `lib/private/kvk-map.test.ts`: two place-item expectations updated for the new place-with-time element.
- **Deliberate breaks:** 8, one per rule, each caught by its test and restored (sha256 checked). The breaks were:
  - keep-in-view returns null;
  - the trail is not filtered by reading;
  - the oldest row wins a slot;
  - the mud is off by one;
  - `repeated` is always false;
  - no older-place line;
  - the button renders without a host;
  - the SQL row `union_id` filter is removed.

  The two tests that changed afterwards were broken and checked again.
- **Screenshots** were taken on a production build (`next build` with the e2e env, flag on), using a temporary preview route and a stub timeline route on invented data; neither is committed. Results at 360 and 1280, light and dark:
  - selection kept across ›;
  - trail 3 dots and a ring at 12:45;
  - "same place as the last reading" at 12:45;
  - the place buttons 44 px high;
  - no sideways scroll.

  Files: `/private/tmp/claude-502/-Users-danilordasilva-orca-workspaces-LAPTracker-unicornfish/565c8119-ac78-4657-a706-6d8b337e03fe/scratchpad/shots-1044/`.

## Open issues
- **Dev-only:** in `next dev` (React Strict Mode), the member sheet closes itself right after it opens. `useSheet`'s layout effect runs twice, and the first `close` event arrives after the second `showModal`, so it reads as the user's own close. The production build is fine. This was already there before this branch.
- The older place's tag can sit on the trail line, so the line crosses its text (visible at 1280 when the place is on the trail).
- At a Fit view where the chosen member is in a group, the trail's ring sits under the group mark.
- At 360 px, when the castle is just off the plot, its arrow and "Castle" can sit on the chosen member's mark at the plot's edge. This was already so with Find; it shows more after a tap on an older place, because the view frames both places.

## Next
- The members' board: add `GhostPlace` under a board map that provides `GhostContext` (no change to the component).
- A public use (finished KvK map) needs its own D163 amendment first.
- The owner's real-phone check of the trail and the older place before the flag goes on (with A2's device checks).

Docs corrected under "Docs stay true": D163 (amendment 2026-11-30d), and the stale "nothing labels by distance" comments in `lib/private/kvk-map.ts`, `app/(private)/_ui/InsightsKvkMap.tsx` and `app/(private)/_ui/kvk-map-true-scale.ts`.

What was missing from the task prompt? Whether the trail should follow the alliance-reading places (the moving mark's) or the player-history rows. The prompt and the issue named history rows, so I used them.

PR: (added by the orchestrator)
