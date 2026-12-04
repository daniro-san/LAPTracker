# fix/978-error-grouping — one PostHog issue per error in the page document (issue 978)

## Built
- `lib/analytics/fingerprint.ts`: `exceptionFingerprint(event)` runs on the event after `sanitiseEvent`. When every exception is unhandled, has at least one frame, and every frame's file equals `$current_url` (both without query string and hash), it returns `page-document|` + per exception: type, scrubbed message with URLs and `/` paths replaced by `<url>`, and each frame's `line:column:function`. Otherwise undefined.
- `lib/analytics/posthog.ts` `before_send`: sets `$exception_fingerprint` from it, after `sanitiseEvent` and `release`.
- `lib/analytics/fingerprint.test.ts`: the same inline error on four pages (root, query string, `/w`, event page) gives one fingerprint; a different message or a different line gives a different one; a frame in a script file (alone or one of two), another page's URL, a handled error and no stack are left to PostHog; no path, workspace, name or private value in the fingerprint.

## Decisions
- Root cause: PostHog builds the fingerprint from the type and, with no in-app resolved frame, the first frame. A frame of an inline or `global code` script has the page's URL as its file, so each page got its own fingerprint, issue and new-issue alert.
- A client-set `$exception_fingerprint` is used before grouping rules and generated fingerprints (PostHog docs: error-tracking/fingerprints, error-tracking/grouping-issues). posthog-js 1.454.5 never sets it itself.
- General rule (orchestrator's panel, 2026-12-04), replacing the first version that matched only the one message at line 1, column 16. The message is used as `scrubMessage` leaves it: digits are already `#` and quoted text `'…'`, so it is stable across pages; URLs and paths are cut so the page never enters the fingerprint. The fingerprint is readable text, not a hash: it holds nothing the event does not already carry.
- Frame shape confirmed with the installed `@posthog/core` parser: `global code@<page>:1:16` gives function `global code`, and `@<page>:1:16` gives `?`, file = page URL.

## Deviations
- Issue 978 was marked blocked by #979. #979 is still open. The general rule does not depend on one message: if #979 keeps more of a message, that error's fingerprint changes once (one more new issue).

## Verified
- `pnpm vitest related --run lib/analytics/fingerprint.ts lib/analytics/posthog.ts lib/analytics/fingerprint.test.ts` (heavy.sh): exit 0, 3 files, 17 of 17 tests.
- Deliberate breaks, file restored and hash checked: page URL in the fingerprint fails "one fingerprint on every page" and "no path…"; type only (no message or frames) fails "two different errors"; `some` frame instead of `every` frame fails "one frame of two in a script file"; keeping URLs and paths in the message fails "no path…".
- Sample (invented data): the found error gives `page-document|TypeError|undefined is not an object (evaluating '…')|1:16:global code` on every page.
- `pnpm check` (heavy.sh) on 2acd54cf: exit 0; 579 test files passed, 5 skipped; 3952 tests passed, 27 skipped.
- Not run: issue step 4, the real SDK in a local production build with the network blocked. Only the SDK's stack parser was run directly.

## Open issues
- `Script error.` events are unchanged, as the issue asks.
- The server-side PostHog timeout while refreshing the board reach cache (issue's separate follow-up) is not touched.

## Next
- Owner, in PostHog (not done here): after release, the old per-page issues stay open and can be merged or resolved by hand; each page-document error's new issue sends one new-issue alert when it first arrives; spike alerts are unchanged.
- Run the production-build check of step 4 if the reviewer wants it before merge.

Docs corrected: docs/decisions/D115 (dated amendment), docs/analytics/tracking-plan.md (changelog line).

What was missing from the task prompt? Whether to wait for #979, which the issue says blocks this work, and that the rule had to be general (added by the panel afterwards).

PR: (added by the orchestrator)
