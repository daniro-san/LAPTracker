# fix/978-error-grouping — one PostHog issue for the page-level browser TypeError (issue 978)

## Built
- `lib/analytics/fingerprint.ts`: `exceptionFingerprint(event)` returns the fixed string `browser-script-typeerror-page-1-16` only when the event, after `sanitiseEvent`, has one exception, type `TypeError`, `mechanism.handled` false, the scrubbed message exactly `undefined is not an object (evaluating '…')`, one frame at line 1, column 16, function `global code` or `?`, and frame file equal to `$current_url` (both without query string and hash). Otherwise it returns undefined.
- `lib/analytics/posthog.ts` `before_send`: sets `$exception_fingerprint` from it, after `sanitiseEvent` and `release`.
- `lib/analytics/fingerprint.test.ts`: one fingerprint on four pages (root, query string, `/w`, an event page) and for the older nameless frame; no path, name or private value in the fingerprint; no match for each condition changed alone (type, message, handled, line, column, function, script file, another page's URL, two frames, no stack, empty stack), two exceptions in one event, and a non-exception event.

## Decisions
- Root cause: PostHog builds the fingerprint from the type and, with no in-app resolved frame, the first frame. This error's only frame is the page's own URL, so each page got its own fingerprint, issue and new-issue alert.
- A client-set `$exception_fingerprint` is used before grouping rules and generated fingerprints (PostHog docs: error-tracking/fingerprints, error-tracking/grouping-issues). posthog-js 1.454.5 never sets it itself, so nothing overrides ours.
- Matched on the event after `sanitiseEvent`, so the message is the scrubbed one and both URLs have no query string. The browser is not a condition.
- The function name is checked against `global code` (Safari's own text) or `?` (what `@posthog/core`'s parser writes when the stack line has no name). Confirmed with the installed parser on `global code@…:1:16` and `@…:1:16`.

## Deviations
- Issue 978 was marked blocked by #979 (the cleaned message may change). #979 is still open. This matches today's message. The test feeds the raw message `… (evaluating 'window.webkit.messageHandlers')` through `sanitiseEvent`; if #979 keeps that path, the first test fails, and #979 must update `MESSAGE` in the same PR (written in D115's amendment).
- The task asked for two tests; a third table test covers the issue's "a real error must never match" list, and a fourth covers two exceptions and a non-exception event.

## Verified
- `pnpm vitest related --run lib/analytics/fingerprint.ts lib/analytics/posthog.ts lib/analytics/fingerprint.test.ts` (through heavy.sh): exit 0, 23 of 23 tests, 3 files.
- Deliberate breaks, file restored and hash checked after each: fingerprint including `$pathname` fails "same fingerprint on every page" and "no path, name or private value"; dropping the page-URL condition fails "script file" and "another page's URL".
- `pnpm check` (through heavy.sh) on the code commit: exit 0; 579 test files passed, 5 skipped; 3958 tests passed, 27 skipped.
- Not run: issue step 4, the real SDK in a local production build with the network blocked. Only the SDK's stack parser was run directly.

## Open issues
- `Script error.` events are unchanged, as the issue asks.
- The server-side PostHog timeout while refreshing the board reach cache (issue's separate follow-up) is not touched.

## Next
- Owner, in PostHog (not done here): after release, the old per-page issues for this error stay open and can be merged or resolved by hand; the new combined issue sends one new-issue alert when it first arrives; spike alerts are unchanged.
- #979: update `MESSAGE` in `lib/analytics/fingerprint.ts` if the scrubbed form changes.
- Run the production-build check of step 4 if the reviewer wants it before merge.

Docs corrected: docs/decisions/D115 (dated amendment), docs/analytics/tracking-plan.md (changelog line).

What was missing from the task prompt? Whether to wait for #979, which the issue says blocks this work.

PR: (added by the orchestrator)
