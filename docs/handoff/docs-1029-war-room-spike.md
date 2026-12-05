# docs/1029-war-room-spike — the war room spike (issue #1029), 2026-12-05

## Built
- `docs/decisions/D187-war-room-for-a-pact.md`: the panel's verdicts on the five questions of the 2026-12-01 comment, the decisions, a proposed D163 amendment (word for word, appended to D163 by the first build PR), the sources and a five-PR build plan.
- `docs/decisions/README.md`: the D187 index line.
- No code.

## Decisions
- **Name:** it is the "war room", not "public". It lives under each alliance's desk (`/w/[slug]/war-room`), signed in through the desk's own Discord check (D71).
- **Who signs in:** there is no separate account, and an alliance without a desk uses D130's free request. A room belongs to one pact. Joining works like this:
  - Any alliance in the room invites; every member alliance sees the pending invite.
  - The invited alliance's officers accept.
  - The room's cap is 10 alliances.
  - Any alliance leaves at once; removal needs a majority of the other alliances.
  - The creator has no extra power.
- **What they see:** C, where everything shared is A.
  - Accepted alliances show as the desk's own centre and size (`mapClusters`), plus each alliance's drawn areas and city picks.
  - An alliance's own members show only in its own view, behind a toggle that is off at first.
  - Never B.
- **Opt-in:** an alliance appears in a room, even as a centre, only after it accepts. Alliances that have not accepted show nothing.
- **The members' board** says which rooms the alliance is in.
- **City split:**
  - Picks are "planned", never "held"; two alliances on one city show as "contested".
  - The 6-city limit, Lv1 first and the border rule are flagged, never blocked.
  - There is no ranking of alliances.
- **PNG:** drawn areas, the city split, tags and landmarks only; no centres, places or names.
- **Retention:** an alliance's areas and picks are deleted when it leaves. A room is deleted 30 days after its last change, or when its last alliance leaves. Centres are never stored.

## Deviations
- The task named option C as "own members individually, others as centres". The panel adopted it with everything shared limited to A. The own-members layer is shown only to that alliance and is never exported. Five personas would block B, and the sixth (the allied war lead) blocks it too.
- **The privacy reviewer changed position after a follow-up.** It first asked for 50×50 cells from at least 5 places. Every desk already shows exact centres of all tracked alliances, so coarsening only inside the room would protect nothing. It agreed to the desk's centre and moved the fix to a follow-up for both.
- **The allied war lead changed position after a follow-up.** It first asked for a vote of all alliances before a new one joins. It accepted no vote, on two conditions: invites visible to all, and no creator powers. Removal by majority meets both conditions and the other personas' wish to remove a spy.
- The owner is not asked anything: the panel agrees on all five questions.

## Note 2026-12-05, after /pr-review of PR 1255
Fixes to D187 (not yet merged, edited in place):
- Centres: `mapClusters` leaves out the caller's own alliance. PR 2 now changes that one function to read a given set of alliances; the room passes its accepted alliances, own included, and the desk's call stays as it is. Centres are still never stored.
- Retention: a deleted workspace counts as its alliance leaving. Its rows go and the room survives for the others. "Last change" is defined (accept, leave, removal, area or pick saved or deleted; not an invite or a vote), and the daily purge moves from PR 3 into PR 1.
- Removal vote: only accepted alliances other than the target vote; pending invites do not vote but count toward the cap of 10; a vote ends after 7 days; a vote by an alliance that leaves is cleared; in a two-alliance room nobody can remove, either leaves.
- Options A, B and C are defined before the verdict table.
- Wording: the "3-to-1 split" and "three personas" now match the table (two wanted host removal, one refused creator power, three did not say). The cap of 10 is the example limit of one hosted Pathfinder, as in the research.
- Panel consistency: the claim "the panel agrees on all five questions" is kept, but only the allied war lead's condition was tested against the vote rule. The two personas who wanted host removal were not asked again, and the 7-day expiry and two-alliance rule were not put to any persona. No verdict in the table changed.

## Verified
- `pnpm check` on the final commit (through `heavy.sh`): see the orchestrator report for the result.
- Sources were read on 2026-12-05. The game's terms were read only; nothing came from the game client or its traffic.
- The panel saw no player data.

## Open issues
- **Centre differencing (owner).** When an alliance's count changes by one between readings, a centre pair gives that member's exact place: (n+1)·c′ − n·c. This is true on every desk map today. D163 amendment 2026-11-28h was the owner's choice, so a fix needs him. The options are a coarse cell, at least 5 places, or no new centre for a reading where membership changed.
- **The 24 h window.** A demoted officer can keep desk and room access for up to 24 h (D71). The privacy reviewer accepts this as a residual risk.
- **Borders.** The border rule of the city split can only be flagged where region borders are measured: 5 of 8 core regions so far, on #1029.

## Next
1. PR 1, rooms and membership, with the D163 amendment appended and a new flag `war-room` (off). Model: Opus, effort high.
2. PR 2, the room's map, through the full review gate of COMMON.md: designer, game designer, game artist, user and adversarial reviewers.
3. PR 3, the city split, with retention.
4. PR 4, drawn areas. Drop it if PR 3 meets the pacts' needs.
5. PR 5, the PNG export.
6. **A follow-up issue for the centre differencing leak**, for the owner.
7. The glossary entry "war room" lands with PR 1.

Docs corrected under "Docs stay true": none. D176 calls it "a public war-room sketch planner". D176 is append-only, and D187 now records that the room is never public.

What was missing from the task prompt? That every desk already shows exact centres of all tracked alliances. This decided the coarsening question, which the brief to the panel had to add.

PR: (added by the orchestrator)
