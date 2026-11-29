# fix/1013-1010-figures

Closes #1013. Closes #1010.

## Built
- #1013, `lib/private/insights-kvk.ts` (`eventOf`): an older KvK's "now" is its last recovery read, else its own night read (#967), else nothing. It no longer falls back to the newest read overall. With no "now" read, `now` and `nowDay` are null, `days` is empty, and the counted members are those in both its Start and End reads (`others` and `left` are 0: no read says who joined or left). Insights and the debrief both use `kvkOf`, so they agree.
- #1013, `lib/private/insights-more-words.ts`: an event with no "now" shows its loss, a third bar "No daily update before the next KvK" with "—" and no bar, the folded line "KvK Sat, Nov 7 · lost 40% · recovery not known", and the counted line without "who is still with us". As the debrief's KvK, its headline says the recovery is not known. The headline moved into `headlineOf` (the lint's complexity limit). `kvkWords` and `kvkLevelWords` take `newest: string | null`. New copy in `lib/private/dictionary.insights-more.ts` (EN, PT, FR): `insights.kvk.headlineNoRead`, `eventLineNoRead`, `countedNoRead.one/other`, `noRead`.
- #1010, `app/_ui/AllianceDossier.tsx`: `allianceHead(page, board)` gives the head's Might (newest daily read, else board), Members of capacity and the board's rank by might. `allianceFacts` uses it. `alliancePageLabel` is the page's label (newest roster, else board), moved from the page.
- #1010, `app/_ui/link-card-facts.ts`: one builder, `allianceHeadCard(label, figures)`, for both alliance pages. `alliancePageCard` passes the alliance page head's Might, Members and Server rank; `boardCard` (history page) passes the board line, as before.
- #1010, `app/_ui/public-reads.ts`: `sharedAlliancePage(unionId, lookup)` is the alliance page's own read (`alliance-page` entry), moved from the page so the picture reads the same entry.
- #1010, routes: `/img/card/alliance/[unionId]` now draws `alliancePageCard` from `sharedAlliancePage(unionId, null)`. New `/img/card/alliance/[unionId]/history` draws `boardCard` from `sharedAllianceCard` (the old route's body). The alliance page's og:description is now the card's line (it was the label only). The history page points at the new route.
- #1010, alliance in an event: `eventAllianceCard` (`app/_ui/event-page.ts`) builds the card from the ledger row on the event page's shared read, with the page's rank. The picture route and the page's og:description both use it. `summaryText` (a second computation with `totalsMetrics`) is removed. `eventCardRows` takes the labels' dictionary, English by default.
- Docs stay true: dated amendments to `docs/decisions/D139-officers-insights-page.md` (the "now" rule in "Who counts") and `docs/decisions/D164-link-preview-cards-on-public-pages.md` (which card each page shows, the new route).
- Tests: `lib/private/insights-kvk.test.ts`, one test with the issue's case (reads on 6 and 14 Nov, KvKs on 7 and 14 Nov): no "now", the loss kept, and the words. `app/img/card/routes.test.ts`, one test for each case (the daily read before the Start, between the Start and End, after the End). Each case checks the alliance page's picture and og:description against its head's Might, Members and Server rank, the history page's against the board line, and the alliance-in-event text against its picture. The existing tests now also cover the history route.

## Decisions
- #1013: the event stays listed with its loss; only "now" and the recovery are missing. Dropping the event would also hide a loss the reads do show. The counted members are then the Start and End members, and the copy says so.
- #1010: the alliance page's card shows what its head shows: Might, Members and Server rank. It no longer shows Kills, because the head has no Kills.
- #1010: the picture reads the page's `alliance-page` entry under the key without today's lookup, because the picture route has no database read of its own (D164 point 3). For an alliance with a lookup today, the page reads the entry keyed by that lookup. Both entries hold the same query and are invalidated on every write.
- #1010: the alliance-in-event card uses the ledger row, not `totalsMetrics`, because only the shared read is available to the picture. `app/_ui/window-rules.test.ts` already holds the ledger row and the summary band to the same figures (D160).

## Deviations
- None.

## Verified
- Built on origin/dev dfa081f5 (it has #1012 as d5bc7b2b; the squash has the same tree as #1012's branch head 9d42b7d3).
- Deliberate breaks, one per rule:
  - `eventOf` with `?? reads.at(-1)` put back fails the new KvK test. Restored and checked by hash.
  - The alliance picture route back to `boardCard` fails the three new #1010 cases. My restore with `git checkout -- <file>` brought back the committed old route instead of my uncommitted version. I wrote it again from the same text. The tests pass on it, and its diff is the intended change.
  - The history page pointing back at `/img/card/alliance/[unionId]` fails the cases. Restored from the commit.
  - No break for the alliance-in-event merge: its text and picture now come from one call, so there is no second computation left to break.
- How the pages show a missing "now" (read from the code): Insights' and the debrief's `Bars` (`app/(private)/_ui/InsightsBars.tsx`) draw no bar for `share: null` and the no-data mark for the value. The debrief card picture uses `based[0]`, the "recovery is not known" headline. No page was rendered.
- `pnpm vitest related --run` on the 15 changed code files: 146 files, 1000 tests pass.
- `pnpm check`: see the final report (run once on the final commit).

## Open issues
- Me (`recoveryLine`, `lib/private/me-parts.ts`) does not use `kvkOf`; not checked for this case.
- `boardCard` drops a figure with no rank, while `boardLine` (the history head) needs Might and its rank to show anything. When the board has Kills but no Might rank, the card shows Kills while the head shows nothing. Not changed.

## Next
- Designer check of the "No daily update before the next KvK" bar and the "recovery not known" line (EN, PT, FR).

What was missing from the task prompt? Which figures the alliance page's card should show. Its head has Might, Members and Server rank but no Kills. I followed D164's rule that a card shows only what its page shows.

PR: (added by the orchestrator)
