# feat/1034-as-of-time — one shared "as of" tracker time beside every figure

Issue #1034. Started by an earlier agent (commit 1511c690, cut off by a Mac restart). This session rebased it on origin/dev, reviewed it against the issue, moved the surfaces that were still left, added the tests and wrote this handoff.

## Built
- `lib/tracker-time.ts`: the one formatter. `trackerTimes` writes the time, `trackerTime` adds the zone word, `trackerSpan` writes a gain's two readings and `asOfText` writes the whole line. It takes a reading's own tracker time: an instant, or the reading's earliest and latest time as a range. It shows the day only when the time is not on the view's day (`ref`). A missing time returns null.
- `app/_ui/AsOf.tsx`: the one component. Small muted text on its own line, real text, nothing rendered for null. `publicAsOf(copy)` gives the public wordings (`ledger.asOf`, `killsRange.trackerSpan`, already in all 17 languages).
- `lib/private/as-of.ts`: the desk's words. `deskTimeWords` gives the desk language on the server clock with "ST". `deskAsOf` gives `asOf.at` and `asOf.span` in EN, PT-BR, FR and RU.
- Inventory (old → new). All go through `asOfText` / `trackerTime(s)` and, where it is a line, `<AsOf>`:
  - Public player page head: `fill(ledger.asOf, clock.at)` → `AsOf`.
  - Public alliance page head and Members card: no time → `AsOf`, using the daily read's tracker time. When the board's might is shown instead, there is no line (`headAsOf`).
  - Event history row lead (`EventLead`), player across events (`PlayerAcrossEvents`), player through event (`PlayerThroughEvent`): ad-hoc `clock.at` / `clock.time` / `kills-shown.trackerTimes` → `trackerTime(s)`.
  - Event row's older figures (`LedgerRow` sub) and Before figures (`toStatRow`, `clock.time`) → `asOfText` / `trackerTime`, with the day when it is off the newest reading's day.
  - Merge simulator footer: `fill(ledger.asOf, clock.at)` → `asOfText`.
  - KvK part of kills context, range picker tracker line, week kills: three copies of `fill(killsRange.trackerSpan, …)` → `asOfText` span + `AsOf`.
  - KvK matchup (public event page): "Read at {time} (Start)". For the opponent this was **our read time** (`kvk_reads.read_at`). Now it is each side's Start readings' tracker times (earliest–latest) through `AsOf`. When one alliance has none, no time is shown. `kvk.readAt` is removed from `lib/copy-kvk.ts` and the 16 translations and their stamps.
  - Discord kills line (`lib/notify.ts`) and event picture heading (`lib/event-image.tsx`): `kills-shown.trackerTimes` (removed) → `tracker-time.trackerTimes`.
  - Desk Opponent card: "read {time}" from the ranks board (our read time) → removed. Our might now shows `AsOf` when it comes from a daily roster, and nothing when it comes from a board row (`newestMight` returns `at: null`).
  - Desk debrief last KvKs, Me's last KvK, and recruit check event cards (`RecruitEvents`, new on dev): `trackerLine` with `lastKvk.tracker(.none)` → `asOfText` span + `AsOf`. An unknown time now shows nothing instead of "Tracker data: not known".
  - Desk recruit check head: `recruit.asOf` "Newest in our stores" → `AsOf`.
  - Desk Members tab: `members.lastRead` "Last update: {when}" → `AsOf`.
  - Desk map Now (places) and map plan start line: `whenIn` + `insights.map.sheet.seenAt` → `trackerTime` / `trackerSpan`.
- Removed keys: public `kvk.readAt`; desk `recruit.asOf`, `lastKvk.tracker`, `lastKvk.tracker.none`, `members.lastRead`.
- Tests: `lib/tracker-time.test.ts` (same day, across days, a few minutes' range, missing). `app/_ui/AsOf.test.ts` (component with null, event lead, alliance head and members, event row older and Before figures). `app/(private)/_ui/AsOfDesk.test.ts` (Opponent card, debrief/Me line, map place, Members, recruit event card). `lib/kvk.test.ts` (matchup side times). Changed tests: `kills-context`, `week-kills`, `event-gains-range`, `kvk-opponent`.

## Decisions
- "Never our read time" applies to figures only. The public Status chip ("Last updated at …") and the admin run times describe our runs, not a figure, so they stay as they are.
- The map sheet's "Last seen in game" row keeps `insights.map.sheet.seenAt`. It is a member's last-seen time, not a reading's time. Its sibling rows in the same sheet use the weekday format, and the shared formatter would have made it differ from them.
- The matchup side time is the earliest–latest of its alliances' Start tracker times, with the End's due time as the reference day. A side where any alliance lacks a time shows none, rather than a partial range.

## Deviations
- The map card's tracker lines (`insights.map.read`, `live`, `baseline`, `clusters`, `shield.scan`, `readingLabel`) and the mud window times (`KvkMudPlaces`, debrief Mud) were not moved. They are sentences with caveats tied to the approved map design ("This is not the time of the places"), and they already use tracker times. Moving them changes approved map copy. See Next.
- "As of {day}" on the alliance statement card and the recruiting list was not moved. It dates the alliance's statement, not a reading, and shows a day only.

## Verified
- Rebase on origin/dev 98fd2533: one conflict in `app/(private)/w/[slug]/recruit/page.tsx`, resolved by keeping dev's `RecruitEvents` and the new `AsOf`.
- `pnpm vitest --run --changed origin/dev`: 1 failure (the map sheet's last-seen row, see Decisions), fixed by reverting that one move. Note: `pnpm vitest related --run <files>` returns "No affected test files" for this file list, even with absolute paths, so `--changed origin/dev` was used to select the same related tests.
- Deliberate breaks, one per rule, each file restored and its hash checked: AsOf renders for null (caught), matchup range ignores a missing time (caught), formatter never shows the day (caught), event row Before figures back to `clock.time` (caught), Members falls back to our read text (caught after the test was tightened).
- `pnpm check`: exit 0.
- e2e at 360 px (`--project=phone`): `public.spec.ts`, `desk.spec.ts`, `desk-kvk.spec.ts`, `desk-insights.spec.ts`, `desk-map-plans.spec.ts`, `desk-account.spec.ts` and `self-report.spec.ts`: 42 passed, exit 0. The wide project was not run.
- Screenshots at 360 px (public player head, public alliance head, event KvK matchup, desk Members): `wt/_shots/1034/`, outside the repo.

## Open issues
- `pnpm vitest related` ignores a long list of paths here (see Verified). The cause was not isolated.

## Next
- Move the map card's tracker lines and the mud window times to `trackerTime`, together with a map-copy review against the approved map design.
- The desk still has `whenIn` (`lib/private/kvk-map-words.ts`) and `dateWords().at` as second date+time formatters for non-figure times (posted at, theft last at). Consider whether they should share `deskTimeWords`.

What was missing from the task prompt? Whether the map card's own tracker sentences count as figures to move, given the approved map design.

Docs corrected (Docs stay true): `docs/decisions/D152-…` (dated amendment: the matchup side's time), `docs/decisions/D155-…` (dated amendment by the earlier agent: Opponent card), `docs/DESIGN.md` (new `as-of` component entry), `lib/i18n/glossary/ru.md` (desk "As of").

PR: (added by the orchestrator)
