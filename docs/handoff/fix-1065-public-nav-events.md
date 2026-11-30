# fix/1065-public-nav-events

## Built
- `app/_ui/EventView.tsx`: the section comes from the route's own path (`drill.path`): `/` passes `section="ledger"`, `/events/[id]` passes `"events"`. The breadcrumb renders only on `/events/[id]`.
- `app/_ui/SiteHeader.tsx`: an event page (`currentId`) defaults to the Events tab. Before, it defaulted to Ledger when the event was the home event, so the newest event opened from Events marked Ledger. This default also covers `/events/[id]/alliances/[unionId]`.
- `app/_ui/EventLabel.tsx`: `eventCrumbs` returns `Events` (link to `/events`) then the event's label (the page itself), through the existing `Breadcrumbs` (44 px lines and links, inline text, wraps at 360 px).
- Tests: `SiteHeader.test.ts` (Events active on a home event unless the route says Ledger), `EventLabel.test.ts` (the crumbs), `e2e/public.spec.ts` (`/` marks Ledger with no breadcrumb; `/events/<id>` marks Events, shows a breadcrumb link to `/events` at least 44 px tall).
- `docs/DESIGN.md`: nav, navigation and breadcrumbs lines say `/events/[id]` has the breadcrumb and which tab is marked.

## Decisions
- No new strings: the breadcrumb uses `copy.site.events`, `copy.site.breadcrumb` and the existing event label. `pnpm i18n:todo` has nothing to translate, so no translator ran and no dictionary or stamp changed.
- The event selector still links the home event to `/`. The issue does not ask to change it.
- The rule sits in `EventView` (from `drill.path`), not in the routes: neither route passes anything new.

## Deviations
- The unit tests do not render `EventView` (it reads the database). "Breadcrumb on `/events/[id]` only" is covered by the e2e assertions plus the `eventCrumbs` unit test.

## Verified
- `pnpm vitest related --run` on the 5 changed source and test files: 18 files, 202 tests passed.
- `pnpm check`: exit 0 (prettier, eslint, tsc, vitest, drift, i18n 17 languages and 3 desk languages up to date).
- `e2e/public.spec.ts` through `heavy.sh`, own Postgres on port 54329: exit 0, 24 passed (phone and wide).
- Screenshots at 360 and 1280 px, `/events/2` and `/`: scratchpad `shots-1065/`.
- Not run: the deliberate-break proof of each rule; the e2e assertions fail on the old default by construction (the seeded home event is the one opened).

## Open issues
- None found.

## Next
- Optional: have the event selector link the home event to `/events/<id>` when the visitor is on that path. Not asked.

What was missing from the task prompt? Nothing.

PR: (added by the orchestrator)
