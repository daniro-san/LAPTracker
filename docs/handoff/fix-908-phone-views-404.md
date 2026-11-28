# fix/908-phone-views-404

Issue #908: every desk view reachable on a phone, and a desk 404.

## Built

- `ViewSwitch` (app/(private)/_ui/MembersHead.tsx) wraps to a second row (`flex-wrap`) instead of scrolling sideways. Chips keep `min-h-11` (44 px). Labels are unchanged.
- The Members tab shows the count of pending /join requests (bottom tabs, rail and sidebar), with a screen-reader text ("{n} requests waiting"). Nothing shows at 0.
  - `toReviewCount` now returns `{ home, requests }` (`Waiting`, `NO_WAITING` in lib/private/import-view.ts). `requests` is one `count(*)` (`countOpenJoinRequests`, lib/repo/join-requests.ts) in the same `Promise.all` the Home count already ran in, only when the `discord_join` switch is on (D126).
  - Home counts it in its own read. The frame's `waiting` prop is now `Waiting`; pages pass it through unchanged.
- Desk not-found page: `app/(private)/w/[slug]/not-found.tsx` renders inside `SignedInFrame` with a title, a short line and a "Back to Home" link, in EN, PT-BR and FR (`desk.notFound.*`, `join.badge` in lib/private/dictionary.join.ts). A signed-out visitor, a member or an unknown workspace gets the public 404.
  - `app/(private)/w/[slug]/[...rest]/page.tsx` calls `notFound()`, so a path no page answers reaches that file (a not-found file runs only for `notFound()`, per the Next.js docs).
  - A not-found file has no params, so proxy.ts passes the path as the `x-pathname` request header and the page reads the slug from it.

## Decisions

- Wrap, not shorten labels: "Former members" fits on a row of its own when needed.
- Count through the existing `toReviewCount` read instead of a new frame read (D135 keeps the frame's own connection for the status bar only).

## Deviations

- DESIGN.md "Nothing short wraps" says chip rows scroll sideways. This issue asks for the view switch to wrap, so that rule does not hold for `ViewSwitch`. DESIGN.md "Nothing short wraps" carries a dated note for it.

## Verified

- `pnpm vitest related --run` on the changed files, then `pnpm check` (format, lint, types, all tests, drift, i18n): passed.
- New tests in app/(private)/_ui/DeskViews.test.ts: switch wraps and keeps Requests; Members tab count; the SQL count (7-day window, own workspace only); desk 404 inside the frame for an officer and the public 404 otherwise.
- Not checked in a browser at 360 px.

## Open issues

- Where Notices lives: a persona panel decided it on #908 (2026-11-28 comment). Notices becomes the fifth tab and Follow-up moves into Members' view switch, in a separate PR after this one. This PR leaves Notices where it is (a Calendar tab).
- The Requests chip inside the switch carries no count; only the Members tab does.

## Next

- The separate PR that makes Notices the fifth tab and moves Follow-up into Members' view switch.
- Screenshots at 360 px of Members (4 views) and a wrong desk link, for the guide.

What was missing from the task prompt? Nothing blocking; the not-found slug source (no params) had to be worked out.

PR: (added by the orchestrator)
