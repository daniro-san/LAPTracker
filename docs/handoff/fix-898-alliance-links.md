# fix-898-alliance-links

## Built
- Alliance page head: "In <event label> →" links to `/events/<id>/alliances/<unionId>` for the newest public event that lists the alliance (`newestEventOf` in lib/queries/alliance-list.ts, read through `sharedRead("alliance-event")`). No link when no event read the alliance.
- Event alliance page head: "Alliance page →" links to `/alliances/<unionId>`. It sits first in `AllianceLinks`, in the head. The Members section is untouched.
- Both links are in app/_ui/AllianceEventLinks.tsx, small text links, `min-h-11`.
- `/alliances`: every row opens `/alliances/<unionId>` (`allianceHref` in AllianceRows.tsx now takes only the id). The page no longer reads the home event's alliance ids.
- Unnamed events: `eventLabel` and `unnamedEvent` in app/_ui/EventLabel.tsx give "Event · Sat, Nov 21" (`site.unnamedEvent`). Used by the event menu, fight clock (heading, row, column), compare picker, player across events, player progress and member history. `EventLabel` now takes `copy`.
- Copy: `site.unnamedEvent`, `alliancePage.inEvent`, `alliancePage.alliancePage`; 17 languages translated and stamped.
- Tests: app/_ui/AllianceEventLinks.test.ts (both links, row target), app/_ui/EventLabel.test.ts (fallback label), lib/queries/alliance-list.test.ts (`newestEventOf` skips an upcoming event with no snapshot and a failed Start).

## Decisions
- "Newest event that read the alliance" is the newest public event whose Start snapshot is complete or partial and holds an `alliance_snapshots` row of the alliance (the planned `alliance_ids` is not enough). It returns 0 for none, because the public cache keeps no null, by `event_at_utc`.
- "Alliance page" link lives in `AllianceLinks`, which only the event alliance page uses, to keep the page function under the lint line limit.
- Polish and Ukrainian use "Wydarzenie: {event}" / "Подія: {event}" for `inEvent` to avoid case inflection of event names.

## Deviations
- The event menu's closed button and the event page's own heading (`clock.long`) keep the date-only text; the issue named menu list, clock, compare and across events.
- `AlliancePublicPage` got a small `HeadActions` helper in the page file for the line limit.

## Verified
- `pnpm vitest related --run` on the changed files: 210 files, 1236 tests passed.
- `pnpm check`: green (prettier, eslint, tsc, all tests, drift, i18n).
- Not run: the pages in a browser (no real data locally).

## Open issues
- None.

## Next
- Check the head at 360 px, where the link pair adds one more wrapped control.

What was missing from the task prompt? Whether the closed event button should also show "Event ·".

PR: (added by the orchestrator)
