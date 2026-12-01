# feat/960-late-start: say when a Start was read after the event began (issue 960)

## Built
- `lib/late-start.ts`: the one rule and the one line.
  - `lateStartMinutes(startAt, eventAt)` gives the whole minutes from the event's start to the Start's tracker time (`source_updated_at`). It gives null when the Start is less than one minute late, or when either time is unknown.
  - `lateStartText(startAt, eventAt, words, label)` gives the line, using `trackerTime` from `lib/tracker-time.ts` (issue 1034). It gives null whenever `lateStartMinutes` does.
  - `eventStartOf(event)` gives `events.event_at_utc`, or null for a manual round, whose stored time is only when it was created.
- Public pages, through `KillsContext` (`app/_ui/kills-context.ts`, `app/_ui/KillsContext.tsx`). The line comes first under the alliance's kills gain:
  - the event ledger (`/` and `/events/[id]`, one assembly in `EventView.tsx`), for every alliance whose own Start row is late;
  - the event's alliance page (`/events/[id]/alliances/[unionId]`), also while the event has no End.
  - When the gain is unknown (for example Origin of the Curse, whose Start→End crosses two windows), the line still shows under the kills figure. The kills shown there still start from that Start.
- Desk debrief (`/w/[slug]/insights/debrief`), through `deskLateStart` in `lib/private/as-of.ts`:
  - under the Thanks card's lead, from the own alliance's Start time in D173's result (`thanksOf` now returns `startAt`);
  - under each Last KvKs row, from that row's Start tracker time (`LastKvk.at` is new).
- Copy:
  - public `killsContext.lateStart` in `lib/copy-kills-context.ts`, translated into 17 languages through the translate-copy flow and stamped;
  - desk `lateStart.line` in EN, PT-BR, FR and RU, stamped.
- Tests: `lib/late-start.test.ts`, three tests (on time, late with minutes, unknown time).
- `docs/DESIGN.md` `as-of` entry: one sentence on the late-Start line.

## Decisions
- "The event's start" is `events.event_at_utc`: 12:00 ST for a KvK and 00:10 ST for Origin of the Curse (`lib/schedule.ts`). Only window 1's Start is checked. Window 2's fight time (12:30) is not stored, so it is not checked.
- The comparison is per alliance: each alliance's own Start row's tracker time, as the issue asks (point 2).
- Under one whole minute late shows nothing. The clock shows minutes, so a few seconds would read "00:10, 0 min later".
- Wording: "Start data is from {time}", never "read at {time}": the tracker time is when the tracker updated the data, not when we read it. I corrected the es and ru translations, which first said "read at".
- On a KvK whose Start is late, the existing KvK-part line says "No reading at 12:00, when the KvK opened: total only". That is correct: there is no reading at 12:00. The late-Start line above it says why.
- The line uses the `AsOf` style: small muted text on its own line, real text.

## Deviations
- Not covered (follow-ups):
  - Event vs event (`EventCompare.tsx`);
  - the KvK matchup;
  - Kills by time ranges starting at the Start;
  - the event picture, the link card and the Discord message;
  - the debrief's download card.
  - The task named "public pages and the desk debrief". These surfaces use other data paths.

## Verified
- `pnpm vitest related --run` on the changed files: 2,129 tests.
  - The first run, during a load average of about 30, had 14 timeouts.
  - The rerun under the heavy lock found 2 real failures: two exact-shape assertions that did not know the new fields (`app/_ui/kills-context.test.ts`, `lib/private/last-kvks.test.ts`). I fixed both and reran those files: 26 of 26 passed.
- Deliberate breaks against `lib/late-start.test.ts`, 3 of 3 caught. The file was restored each time and its hash checked.
  - on time counted as late (`>= 0`): the on-time test failed;
  - minutes rounded instead of whole (`Math.round`): the late test failed;
  - the unknown-time guard removed: the unknown-time test failed.
- `pnpm check`: exit 0.
  - 3,736 tests passed, 27 skipped;
  - i18n: 17 public and 3 desk languages up to date.
- e2e at 360 px (`--project=phone`), `e2e/public.spec.ts` and `e2e/desk-insights.spec.ts`: 21 passed, exit 0. The wide project was not run.
- Screenshots at 360 px, from the seed with the newest KvK's Start rows moved after 12:00 (20 to 23 min late). They were taken with a temporary spec that was not committed.
  - `public-ledger-360.png`: the line under LNK's kills gain on the ledger.
  - `public-event-alliance-360.png`: the same line on the event's alliance page.
  - `desk-debrief-thanks-360.png`: on the debrief, the line under this KvK's Last KvKs row and under Thanks. The older, on-time KvK row has no line.
  - The spec's last two steps did not run: a second Last KvKs scroll and the older-ledger "no line" check. Its scroll locator timed out (exit 1). The first desk shot already shows the Last KvKs line.

## Open issues
- Window 2 of Origin of the Curse (fight 12:30, Start due 12:15) is not checked: its fight time is not stored (issue 960, "To decide" point 3).

## Next
- Add the line to the surfaces under Deviations, from the same `lateStartText`.
- Decide where window 2's fight time lives (issue 960 point 3), then check window 2's Before the same way.
- After the 2026-12-05 Origin of the Curse, run the read-only counts the issue plans.

What was missing from the task prompt? Which time is "the event's start". The schedule stores only `event_at_utc` (window 1), so window 2 could not be covered.

PR: (added by the orchestrator)
