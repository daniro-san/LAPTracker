# fix/home-kills-by-time: `/` shows the server's Kills by time, as `/events/[id]` does

## Built
- `app/(pages)/page.tsx` passes `ServerKillsByTime` to `EventView` as `belowMovers`, the same way `app/(pages)/events/[id]/page.tsx` does, with `path: "/"`. #917 had added it to the event page only, so the home event's page had no "Server kills by time". Choosing the newest event in the date menu, which links to `/`, didn't show it either.
- `generateMetadata` on `/` doesn't index a chosen range (`kills_from`, `kills_to`, search or page), as on the event page.
- e2e: the home page test checks that the region "Server kills by time" is visible.

## Decisions
- Kept `/` as its own page and didn't add a redirect to `/events/<id>`. The date menu and shared links keep working.

## Deviations
- None.

## Verified
- `pnpm check` passed on the commit. `pnpm vitest related` found no unit tests for the page, so the new e2e check runs only in CI.

## Open issues
- `/` still has no link-preview card with the ledger's first rows (issue 830 added it to `/events/[id]` only). Follow-up.

## Next
- Follow-up: the link preview card on `/`.

What was missing from the task prompt? Nothing; the owner reported the difference between `/` and `/events/354`.

https://github.com/daniro-san/LAPTracker/pull/996
