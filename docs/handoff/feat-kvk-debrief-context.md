# feat/kvk-debrief-context — KvK debrief context (issues 920, 924; 941 and 950 wait)

## Built
- **Might beside kills (#920), desk debrief only.** Each thanked member's row shows "Might −5.2M" under their kills gained: End − Start might from the same Start and End rows as Recovery (`scheduledEventMight`). Null when either might is unknown; then nothing is shown. One neutral note above the list: "Under each member's kills: their might change from Start to End. Kills count attacking and defending." No cause is claimed (D173 point 9).
- **Top 5 share (#924 turnout).** "The 5 biggest gains made X% of the kills gained together." It shows only when more than 5 members gained kills. It is `killsTurnout`'s existing `top` (the Thanks list's own counting). No names, no top-1 share (#924's adversarial review).
- **When the kills came (#924 breakdown).** A new card after Thanks, with bars and numbers in HTML (D68/D158): "Before 12:00, from the Start", "12:00–16:00, the KvK", "After 16:00, to the End", and "No clear time" when some gains can't be split. `lib/private/kvk-debrief-when.ts` (pure):
  - It splits at the KvK's own time (`event_at_utc`) and at the end of the game's clock, `event_at_utc + KVK_MINUTES` (240 minutes, 12:00–16:00 ST; owner, 2026-11-29). `KVK_MINUTES` is new, in `lib/schedule.ts`.
  - It needs the alliance's usable sample at exactly those two times. With an End due at or before 16:00, the End is the close and the After row is left out ("12:00 to the End, the KvK"). A missing reading gives one line, "No reading of the alliance at 12:00, so the kills are not split by time", and no bars.
  - A member's gain is split only when the Start, both readings and the End all have their kills (listed once), the values never go down, and End − Start equals their Thanks gain. Otherwise all of it goes to "No clear time". Nothing is estimated, so the parts always add up to "Kills gained together".
  - Members come from `eventReadings` (one statement, own alliance, already used by the desk KvK map).
- Copy in EN, PT-BR and FR (`lib/private/dictionary.insights-debrief.ts`). There is no public copy, so translate-copy was not needed.

## Decisions
- **The kills rule.** Every new kills figure uses the rule the debrief's Thanks list uses today (`recapKills` + `killsTurnout`, D159 post 5), not `lib/kills.ts`. Reason: `lib/queries/kills-callers.test.ts` forbids any page from loading `lib/kills.ts` until D173's PR D changes every page at once, and D173 point 8 requires proof on real data first. Within the page, the same question gets the same number: the split's parts add up to the Thanks total, and the top-5 share comes from the same gains. When PR D moves the debrief to `killsBetween`, `kvkWhen` should take its gainers from that result. Its rules for "no clear time" already match D173 (unknown is not 0, a falling value is unusable, no estimate).
- **The KvK clock.** The split follows the 12:00–16:00 event clock (the owner's game fact of 2026-11-29), not the 10:45→14:00 kills-range window in `app/_ui/kills-range-choice.ts`. That window is unchanged. Its 14:00 end does not match the event clock now, so the owner should decide whether that preset stays (see Open issues).
- The desk only. The public pages (#920's compact range rows, timeline and Movers rows; #924's ledger and alliance-page bars and split line) wait for PR D. They are about to move to `lib/kills.ts`, and a figure added now would use the old rule there.

## Deviations
- #920 asked for might on public range rows, the player timeline and Movers. This PR adds it only to the desk debrief, for the reason above.
- #924's headline asked for "the KvK window as the main figure, with Pre-KvK second". The debrief keeps its Start→End total as the headline (it is the Thanks list's figure and the card's) and shows the KvK part as a row under it.

## Verified
- `pnpm vitest related --run` on the changed files: 315 files passed, 3 skipped (2179 tests).
- Deliberate breaks (queue 2), each restored, hashes checked: 5 of 6 caught (no monotonic check, missing reading not named, a zero "No clear time" row shown, End-before-close ignored, might without its Start). One survived: `top` set to the whole gain. The seeded KvK has 2 gainers, so the top 5 is the whole gain, and the share line shows only with more than 5 gainers. The share is `killsTurnout.top`, which lib/compute's tests cover.
- Screenshots at 360 px, EN, light and dark, from the e2e seed (production build). The seed's newest KvK has no 12:00 sample, so the new card shows its "not split" line. The bars are covered by the unit test. The shots are in the orchestrator's scratchpad, not in the repo.
- Proof SQL for event 354 (counts and sums per alliance id, read-only), in the orchestrator's scratchpad. Run on the local e2e seed: it gives the page's figures for the newest KvK (10 of 10, 900K, top 5 = 50%, might −40M in total, no 12:00 sample), and on the older seeded KvK its parts add up to the total.
- `pnpm check` on the final commit.

## Open issues
- **Merging with PR #1017.** It keeps its own war length (`KVK_WAR_MIN` in `config/kvk-map.ts`) and is moving it to 12:00–16:00. After both merge, one of the two constants should import the other ("Reuse, one source"). Both PRs change the Thanks row on the page: #1017 adds the mud line under the kills, this PR adds the might line. Keep both lines, kills first.
- **The kills-range window.** `KVK_WINDOW` (10:45→14:00) predates the 12:00–16:00 fact. Changing it is the owner's call.
- **#941 waits** for the owner: which side (attack or defence) each past KvK was on, and approval of a new field plus /admin input. `kvk_opponents.result` is the battle only (owner, 2026-11-29) and must not set the side.
- **#950 is a spike**, and its build waits on #929 (PR D) and #941.

## Next
- After PR D: move `kvkWhen`'s gainers onto `killsBetween`'s members, and add #920's might and #924's split, turnout and bar to the public pages through `lib/queries`, with translate-copy.
- #941: once the owner answers, a decision, an `events` field for side and server set on /admin, and copy in every language.
- #950: run the spike on stored `player_history` rows (counts only), after #941.

What was missing from the task prompt? Whether new figures may use `lib/kills.ts` before PR D. The guard test forbids it, so I used the debrief's current rule.

PR: (added by the orchestrator)
