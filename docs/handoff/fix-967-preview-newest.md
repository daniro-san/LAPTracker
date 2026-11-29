# fix/967-preview-newest

Closes #967.

## Built
- `app/_ui/PlayerDossier.tsx`: new `playerNewest(player)`. It returns what the player page's head shows as newest: the alliance (`playerAlliance`), Might and Kills from the newest reading by its data's time (daily read or event), else the newest event sighting's, and that reading's time. `playerFacts` now takes its result instead of computing Might and Kills itself. New type `PlayerRead` (the `sharedPlayer` value).
- `app/_ui/link-card-facts.ts`: `playerCard` takes the whole shared read and uses `playerNewest` for the subtitle, Might and Kills. Before, it used `history.current` (the newest event sighting only) and the newest event's alliance.
- `app/(pages)/players/[uid]/page.tsx`: the head (facts and "As of"), the breadcrumb's alliance and `generateMetadata` all go through `playerNewest`. `app/img/card/player/[uid]/route.tsx` passes the whole shared read to `playerCard`.
- `lib/private/insights-kvk.ts` (`eventOf`): an older KvK's "now" falls back to its own night read (the event day's read after the End) when no later day before the next event has a read. Before, it fell back to the newest read overall, so the next KvK's loss showed as this one's. The comment that the event day's read "only repeats the End read" is replaced: that read can be many hours after the End.
- Tests: `app/_ui/PlayerDossier.test.ts` "the player's link preview", one case each for the daily read before the Start, between the Start and End, and after the End. `lib/private/insights-kvk.test.ts`: one test for the older event's "now"; the existing test's comment about the event day's read is corrected (its own data has 10 of 40 back on that read).

## Decisions
- The card's subtitle now follows the head's alliance (`playerAlliance`), not the newest event's tag and the newest stay's name. Same cause as the figures: the card chose its own "newest".
- Level stays `history.current.lv` on both: the page and the card already read it from the same place, and daily reads carry no level.
- Insights' recovery days still start the day after the event. Leaving out the event day's read does not make any shown figure wrong (see Verified), so it is not changed. Only the older event's "now" was wrong.

## Deviations
- None.

## Verified
- Reproduction on origin/dev 3b662a8e, invented data (event Sat 10:00–14:00 ST; End 37.0M might, 1.09M kills; daily read of data from Sat 23:31 ST with 40.7M and 1.04M): the head said 40.7M and 1.04M; the card (og:description and the picture's figures, which are the same `LinkCard`) said `Might 37.0M · Kills 1.09M · Level 25`. With the daily read before the Start or between the Start and End, the figures matched, but the card's subtitle was `[OGs]` and the head's `[OGs] OldGrandmas` (the daily read's alliance name). After the fix all three cases match.
- Picture: the route draws the `LinkCard` that `playerCard` returns, the same object `cardText` turns into og:description. `app/img/card/routes.test.ts` still draws the player PNG (1200 × 630) and checks the metadata text; it has no daily read, so its values are unchanged.
- Caching (read from the code): og:description is built in the page's own request from the same `sharedPlayer` entry as the page, so it cannot differ from the page. The picture reads the same entry (invalidated on every write, D143), but its response has `Cache-Control: public, max-age=300, s-maxage=300, stale-while-revalidate=3600` (D164). After a write, a CDN copy of the picture can be up to 5 minutes old, and on the first request after that, one copy up to about 65 minutes old can still be served while it revalidates. Chat apps also keep their own copy of a preview; that is outside the site.
- KvK, invented data (one member: Start 100, End 60, Sat 23:37 ST read 70, Sun 80, Mon 90):
  - newest event: recovery days Sun 50 %, Mon 75 %, now 90; before and after the fix. The Saturday read (25 % back) is not a day.
  - Saturday night, only that read: days none, now 70; unchanged.
  - older event (Start 100, End 60, its night read 70) followed by a KvK a week later (End 50, night read 55), with no read in between: now was 55 from 2026-11-14 (the next KvK's night); after the fix it is 70 from 2026-11-07.
  - Me (`recoveryLine`, `lib/private/me-parts.ts`): with only the Saturday-night read, no line; on Sunday "back to 80 %". The line waits for the day after, but no figure is wrong. Not changed.
- Deliberate breaks, each restored and checked by hash: `playerCard` back to `current.power` fails "after the End" (37.0M); `eventOf` without the night-read step fails the new KvK test.
- `pnpm vitest related --run` on the changed files: 6 files, 104 tests pass (player); 48 files, 273 tests pass (KvK).
- `pnpm check`: the first run failed only on Prettier formatting of the two test files; after `prettier --write`, the full `pnpm check` passes on this branch's commit.

## Open issues
- `playerInAlliance` (`lib/queries/alliance-page.ts`) orders by `read_day`, then data time; the head orders readings by data time. Reproduced with invented data: alliance 7's Thursday read of data from Thu 23:31 ST, and alliance 9's lookup on Friday 00:05 ST holding data from Thu 23:20 ST. The read is alliance 9's (newer day), the newest reading is alliance 7's (newer data), so `playerAlliance` falls back to the newest event's alliance (`[OLD] Old alliance`, linked to the event page, no server, rank or quest points), while Might comes from alliance 7's read. Ordered by data time it shows alliance 7 with its server and rank. Not changed here: it changes a query outside the preview, and `source_updated_at` is nullable, so the order needs `nulls last`. The card follows the head either way, so the preview and the page agree.
- Alliance page `/alliances/[unionId]`: the head's Might is the newest daily read's (`allianceFacts`: `page.might`, else the board's), while the card picture (shared with `/alliances/[unionId]/history`) shows the ranks board's Might and Kills, as D164 says. The history page's head shows the board line, so the card matches that page but not the alliance page. One picture URL serves two pages that show different figures; this needs a decision (a second card, or the daily might on both).
- Alliance in an event: og:description comes from `totalsMetrics` on the page's read (`loadAlliance`), the picture from the event ledger row (`eventCardRows`), as D164 says. Both are event readings, so not this issue's cause, but they are two computations of one set of figures (reuse rule follow-up).
- Event (`/` and `/events/[id]`): text and picture both use `comparisonRows` on `loadEventPage`; no daily reads. Not affected.
- Compare and the other pages (`/events/compare`, `/alliances`, `/players`, …) set no preview card. "Player event" (Through the event) has no preview of its own; it is part of the player page.
- Date labels: a daily read is labelled with its server day, an event reading with the viewer's clock. In a zone ahead of the server, an End labelled with the next date can come before a daily read labelled with the previous date (for example "Nov 29, 01:31 · event reading" before a "Nov 28" read). The order is right. No label was built; a designer should say whether one is needed.

## Next
- Decide the `playerInAlliance` order (data time with `nulls last`, as the head), with one query test.
- Decide the alliance page's card (see Open issues).
- Merge the alliance-in-an-event card's two computations into one.
- Designer check of the date labels.
- D164 point 2 says the player card shows "the summary band"; the page now calls it the head. Wording only.

What was missing from the task prompt? It named "Docs stay true" as a CLAUDE.md rule, but CLAUDE.md on origin/dev 3b662a8e has no such rule. It also named "player event" and "compare" previews, which do not exist as cards.

PR: (added by the orchestrator)
