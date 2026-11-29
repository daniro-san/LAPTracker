# refactor/event-route-shared: `/` and `/events/[id]` build the event page from one module

## Built
- `app/_ui/event-route.tsx` holds what both routes share: `eventRouteMetadata(id, searchParams)` (title, link-preview card, noindex when a Kills by time range is chosen) and `EventRoute({ id, path, searchParams })` (`EventView` with the server `ServerKillsByTime` as `belowMovers`).
- `app/(pages)/page.tsx` and `app/(pages)/events/[id]/page.tsx` are thin wrappers. They differ only in the event they load (`null` = the home event, or the id) and the page's own path (`/` or `/events/<id>`).
- `/` now has the link-preview card (`og:image` = `/img/card/event/<id>`, issue 830), which only `/events/[id]` had.
- e2e: the home page test reads `og:image` on `/`, then checks that `/events/<that id>` has the same value.

## Decisions
- `id === null` means the home event, so "no event" is handled by it in the shared code: `/` gives `EmptyEvents` and empty metadata; an id gives `notFound()` and `notFoundTitle()`. A malformed id never reaches the shared code: the event route handles it first with `notFound()` / `notFoundTitle()`, as before.
- On `/`, the Kills by time `eventId` is `page.detail.id` (as #996 did); on `/events/<id>` it is the same value as the id.

## Deviations
- None. `EventView` and `KillsByTime` are unchanged.

## Verified
- `pnpm vitest related` on the changed files passed. `pnpm check`: see the commit's result in the report.
- Local dev server with the invented seed: `/`, `/events/1`, `/events/2` return 200, each with one "Server kills by time" heading; `/` has `og:image` `/img/card/event/6` and `/events/6` has the same one. A range in the query gives `noindex` on both; `/events/999` and `/events/abc` return 404.
- The e2e test was not run locally (it needs a production build); CI runs it.

## Open issues
- None.

## Next
- Follow-ups: none.

What was missing from the task prompt? Nothing.

https://github.com/daniro-san/LAPTracker/pull/1001
