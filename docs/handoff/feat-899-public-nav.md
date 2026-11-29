# feat/899-public-nav — public navigation and /events index (#899)

## Built
- `SiteHeader` (app/_ui/SiteHeader.tsx): on public pages, a navigation row under the sticky bar: Ledger · Events · Alliances · Players · Fight clock. The fight clock link shows only once an event has 15-minute readings (issue 473). The row is not sticky, so the sticky bar keeps its height. It is one row that wraps, each link ≥ 44 px tall, and the page's section is underlined in plum with `aria-current="page"`. Its accessible name is "Pages". /admin (`publicPage={false}`) does not get it.
- The date menu only switches events now: the fight clock item left it (#899).
- `section` is set on the alliance pages (`alliances`), the fight clock (`fightClock`), compare and /events (`events`). An event page defaults to `ledger` for the home event and to `events` otherwise.
- `/events` (app/(pages)/events/page.tsx): every public event from `sharedEvents` (`listEvents`, `publicEvent`), newest first, 25 to a page (`?page=`). A row shows the title (or the long date while the event keeps its generated name), its type (KvK, Origin of Chaos, Manual round) with the date when titled, and "latest" on the home event. The whole row links to `/events/<id>`. With no events it shows the empty page.
- `app/_ui/event-index.ts`: the paging and the type. A KvK is a scheduled event on `isKvkDay`, as `kvkOf` decides it.
- The home event's page links to the newest event when that is another event. While that event is upcoming (still ahead, no complete reading: `isUpcoming` in app/_ui/event-index.ts) the link says "Next event: <long date>", else "Newest event: <title or long date>", never the generated "Event · …". An upcoming event has no data yet, so it does not take `/`, but its page shows the KvK matchup when the flag is on.
- /events marks an upcoming event "upcoming" beside its type, by the same rule (coordinator review).
- `Pager` moved from /alliances into app/_ui/Pager.tsx, so /alliances and /events share it.
- Copy: `site.nav`, `site.fightClock`, `site.newestEvent`, `site.nextEvent`, `eventIndex.*`, translated into all 17 languages by the translate-copy flow, then stamped.
- DESIGN.md "Navigation and hierarchy": the header rule now names the navigation row.

## Decisions
- Nav items: #899's list (Ledger, Alliances, Players, Fight clock) plus Events from the task.
- The row sits under the lace, not in the sticky bar. At 360 px the bar already holds the seal, the search, the date menu and the gear.
- The header's magnifier link stays. It no longer carries `aria-current`, so only one link is marked current.
- /events links every event to `/events/<id>`, the home event too, as the task asks. The date menu still links the home event to `/`.

## Deviations
- None from the task.
- Assumption: "Next event" needs the event to be still ahead as well as to have no reading. A past event with no reading (a failed one) keeps "Newest event" and gets no "upcoming" mark.

## Verified
- `pnpm vitest related --run` on the changed files: 224 files, 1,465 tests. All passed once the new header test's regex was fixed.
- New tests: `app/_ui/event-index.test.ts` checks visibility (no rehearsal, no admin-only round), newest-first order, types and the upcoming mark on PGlite. `SiteHeader.test.ts` was updated: the date menu has no fight clock, and the nav marks its section.
- Real pages (`pnpm dev:local`, invented seed, local Postgres), checked in Chrome through playwright-core:
  - 360 px EN light: /events and /.
  - 360 px EN dark: /alliances.
  - 360 px FR: /events. The row wraps to two lines.
  - 360 px DE: /.
  - 1280 px EN: /events.
  - No page scrolls sideways; every nav link is 44 px tall.
  - After the review fix, 360 px EN light again: "Next event: Sunday, December 6 →" on /, and "Origin of Chaos · upcoming" on /events.
- `pnpm check` on the final commit (see the PR).

## Open issues
- Pre-existing: at 360 px in French, on pages with no current event, the header's "Tous les événements" crowds the wordmark ("Registre" touches the search button). The same happens on /alliances on `dev`.
- "Origin of Chaos" stays English in every language. No translation has a sourced game name for it.

## Next
- #905 (D122 spread and full-row links) is not part of this change. /events rows are already full-row links.
- A persona or UX pass on the nav row at 390/412 and in WebKit, which this change did not run.

What was missing from the task prompt? Whether the event alliance pages under /events/<id>/alliances belong to Events or Alliances in the nav. They follow their event (Ledger or Events).

PR: (added by the orchestrator)
