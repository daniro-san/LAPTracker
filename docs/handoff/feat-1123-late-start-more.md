# feat/1123-late-start-more: the late-Start line for Origin of the Curse window 2, and on more surfaces (issue 1123)

## Built
- Priority 1: window 2 of Origin of the Curse.
  - `lib/schedule.ts`: `ORIGIN_OF_CHAOS.fights` holds each window's fight time (00:10, 12:30 ST). `windowFightAt(eventAt, n, cfg)` gives window n's fight time. Window 1 is `eventAt` itself. A later window is given only when `eventAt` equals the time the schedule gives an Origin of the Curse on that server day; otherwise null. No column was added.
  - `lib/late-start.ts`: `windowStartOf`, `lateStartLines` (one line per late window, window 1 in the event's label, a later window in a `{n}` label), `latestAt` (the latest tracker time of an alliance set). `lateStartText` takes an optional window `n`.
  - `lib/queries/window-starts.ts` `laterWindowStarts`: each alliance's `source_updated_at` at the Before of window 2 and later. Empty for a one-window event.
  - `app/_ui/kills-context.ts`: `loadLaterStarts` (React `cache`), `lateStartLine`, `lateStartOf` (now takes the event, the later starts and the alliance), `lateStartNotes` (Kills by time).
  - Ledger and the event's alliance page now also show window 2's line.
- Priority 2 surfaces, all through `lib/late-start.ts`:
  - Event vs event: under each card, per event, before the KvK part. `AllianceEventFigures.startAt` is new (the Start row's tracker time).
  - KvK matchup: under the Start-to-End change, one line per side whose latest Start tracker time is late, prefixed `Server 326:` (`matchupLateLines`).
  - Kills by time: a range whose From is a Start adds the line to the range notes, on the event page's server list and the alliance page's member range. It uses the latest tracker time of the From reading.
  - Discord message: one line per late window after the Start line (`lateLines` in `lib/run-notify.ts`, from the latest tracker time of each window's Start rows).
  - Event picture: a short one-line note under the Kills heading, `Window 2 Start data 17 min late` (`discordCopy.image.lateStart` / `lateStartWindow`).
  - Link card (event alliance card): the short note under the kills change, one-window events only.
  - Debrief download card: the desk line under Thanks' lead, as on the page. `debriefCard` takes the server zone.
- Copy: public `killsContext.lateStartWindow`, 17 languages, stamped. Discord `image.lateStart`, `image.lateStartWindow` (English only, D48). No new desk string: the card reuses `lateStart.line`.
- Tests: `lib/late-start.test.ts` (window 2 late, window 2 on time), `app/_ui/late-start-surfaces.test.ts` (Event vs event, matchup, Kills by time, Discord message and picture, link card), `lib/private/kvk-debrief-thanks.test.ts` (download card).

## Decisions
- Window 2's fight time comes from the schedule, checked against the stored event time, so a moved or renamed event's window 2 shows nothing rather than a guess.
- Lines about many alliances at once (matchup side, Kills by time server list, Discord message, picture) use the latest tracker time of that Start. One late alliance is enough for "kills from before then are not counted" to be true for part of the figure.
- Kills by time cannot start at window 2's Before: `rangeReads` leaves out rows between windows. So only window 1's Start (and a KvK's) gets the note there.
- The link card leaves out the note on several-window events. "Known kills only" already sits in that slot, and both do not fit in the 268 px figure column.
- I translated the one new public string myself from each language's own `lateStart` sentence and its existing word for "window" (`windowsMissing`), instead of starting 17 translator agents for one sentence. Then `i18n:stamp`.

## Deviations
- The debrief's download card and the matchup were not captured in screenshots. The e2e seed has no KvK matchup opponent, and the debrief card route answered 404 on the seed's dates. The card is covered by its unit test.
- `lib/private/kvk-debrief.test.ts` gained a `cardOf` helper: adding the zone argument pushed the file over the 400-line limit.

## Verified
- `pnpm vitest related --run` on the 26 changed TS files: exit 0, 2,673 passed, 23 skipped.
- `pnpm check`: exit 0, 3,757 passed, 27 skipped; i18n 17 public and 3 desk languages up to date.
- e2e `e2e/public.spec.ts` and `e2e/desk-insights.spec.ts`, `--project=phone`, on a private Postgres: exit 0, 21 passed. The wide project was not run.
- Deliberate breaks, each restored and its hash checked:
  - window 2 fight read as 12:31: the late test failed; window 2 given window 1's time: both window 2 tests failed;
  - Event vs event line removed, matchup on the earliest time, Kills by time note on a sample, Discord reading window 1's After as window 2's Start, link card note dropped, debrief card line dropped: each failed its own test.
- Screenshots in `wt/_shots/1123/` (360 px, invented data: an Origin of the Curse copied from the seed's KvK, window 2 Start at 12:47 ST; the newest KvK's Start moved to 12:21 ST), taken with a temporary spec that was not committed: `origin-ledger-360.png`, `origin-alliance-360.png`, `kvk-event-360.png` (ledger and Kills by time), `compare-360.png`, `link-card-kvk.png`, `discord-picture-origin.png`.

## Open issues
- The schedule's past events keep the right window 2 time only while `ORIGIN_OF_CHAOS.fights` stays the same. If the game moves window 2, older events would need their time kept another way (a dated table or a column).

## Next
- After the 2026-12-05 Origin of the Curse, run issue 960's read-only counts to see how often each window's Start is late.
- Decide whether Kills by time should offer window 2's Before as a range edge.

What was missing from the task prompt? Whether the link card should carry the note when "Known kills only" already fills its slot; I left it out there.

PR: (added by the orchestrator)
