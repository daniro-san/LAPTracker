# chore/781-observability-gaps

Issue #781: the observability and analytics gaps from the 2026-11-28 PostHog review, checked again against origin/dev (c7688c33) and PostHog project 741657 (read-only) on 2026-12-04.

## Built

- The phone's share target (`/w/[slug]/share`, D110) now sends two server events after the response:
  - `ws_share_target_started` for every share that reaches the route with browser-made headers;
  - `ws_share_target_failed` with `reason` when the share made no draft: `signed_out`, `limit`, `empty`, `busy`, `read`, `unreadable`, `drafts`, `no_draft`.
  - Both are on the server's fixed id with no person. `workspace` and `alliance` are added only when an officer of that workspace is signed in. They never carry a picture, its text or who sent it.
- The route's body moved into `importShare`, which returns the page to go to and the failure reason, so one place (`countShare`) sends the events. The redirects are unchanged.
- `lib/analytics/server.ts`: the two events and `ShareTargetFailure`. The no-person workspace events (`alliance_link_opened` and the two new ones) share the switch's `default`, to stay under the lint complexity limit.
- Tracking plan: a row under "Server-side signals", the "Phone share drop" insight, a dated "Changed" entry, and a "Not tracked, on purpose" line for flag exposure.

## Gap status

| Gap in #781 | Status |
| --- | --- |
| Server exceptions without route, name or stack | Closed before this PR (#598) |
| `release` on error events (and `commit` on the server) | Closed before this PR (#798) |
| Sign-in step and failure events | Closed before this PR (#798) |
| Share thanks: start and failure events | Closed before this PR (#798) |
| Screenshot import: start and failure events | Browser closed in #798; the phone share target closed here |
| Same browser error grouped once (#978) | Closed in code by #1216 (merged 2026-12-04). It was not in v5.99.0, so production still splits it |
| Feature flag exposure (`$feature_flag_called`) | Closed by design, documented here (see Decisions) |
| Brave/iOS noise and the alert destination | PostHog settings, the owner's choice (see Next) |

## Decisions

- **Flag exposure is not tracked.** D91 reads flags on the server for the whole deployment with the fixed id `laptracker-server`. The browser loads no flag SDK (`advanced_disable_feature_flags: true`), so every visitor sees the same value. A per-visitor exposure event would only repeat the gated page's views, and sending one would need a visitor id the flag read deliberately does not use. When a flag was on is in the flag's History tab in PostHog.
- **New event names instead of reusing `ws_screenshot_*`.** The browser funnel `ws_screenshot_started` → `ws_screenshot_sent` would be skewed by phone shares, which send no `ws_screenshot_sent`.
- **No success event.** A share with `started` and no `failed` made at least one draft. The task asked for start and failure only.
- **A signed-out share has no workspace.** The slug in the path is not verified without a session.

## Deviations

- None from the task.

## Verified

- `pnpm vitest related --run` on the five changed files, final code: exit 0, 273 files passed and 3 skipped; 2094 tests passed and 23 skipped. An earlier run caught one wrong expectation in my own test: the alliance label is `OGs` from config, not null. I fixed the test.
- `pnpm check` on afc9c28c: exit 0. It ran prettier, eslint, tsc, vitest (590 files passed and 5 skipped; 4065 tests passed and 27 skipped), drizzle drift ("nothing to migrate") and i18n (17 languages, plus 3 desk languages, up to date).
- Deliberate breaks, one per behaviour. Each was caught, and each file was restored and its md5 checked:
  1. `limit` and `empty` send no failure: "sends a start, and a failure only with its reason" fails.
  2. The officer's display name sent as `workspace`: both route tests fail, including the privacy test.
  3. A signed-out share names the slug: the privacy test fails.
  4. The failure's wire properties drop `reason`: the server.test case and the route test fail.
  5. `ws_share_target_failed` renamed in the tracking plan: both plan tests in `events.test.ts` fail.
- The privacy test checks the batch body PostHog would get. It must not contain the display name, the Discord id, the session token, or any word line of the recorded OCR page. A signed-out share must carry no `workspace`.
- PostHog (read-only, counts only, 14 days to 2026-12-04):
  - 1,393 `$exception` events. 1,298 are from Brave on iOS: 996 are `Script error.` and 302 are other errors. 30 are server events.
  - The `TypeError: undefined is not an object (evaluating '…')` is still split across about 15 fingerprints, one per page, because #1216 is not released yet.
  - The "Error spike per workspace" alert is Firing (last value 73). It notifies only by email to its one subscriber and has no destination.
  - Error tracking posts new and spiking issues to Discord.
  - There are no suppression rules and no grouping rules.
- Nothing was changed in PostHog. No upstream API was called and nothing was sent to PostHog: the tests use a stand-in fetch.

## Open issues

- A failed `silent` sign-in renewal still reads as `denied` in `ws_sign_in_failed`. Separating it needs `silent` in the D73 state, which is a sign-in protocol change and out of this PR's scope. The tracking plan already says so.
- The project's replay setting has network body and header capture on (`recordBody` and `recordHeaders` true). The browser sets both to `false`, and posthog-js 1.454.5 lets the client's `false` win (`extensions/replay/external/config.js` lines 276–277). So nothing is recorded today, but the project setting is one SDK change away from recording desk API bodies.

## Next

- Owner, in PostHog project 741657:
  1. **Alert noise.** Edit the "Error spike per workspace" insight: add the filter `$exception_values` does not contain `Script error.`. Its breakdown by `alliance` also has a "none" series from public pages, where all the Brave noise lands. Either filter `alliance` is set, or accept that series. Add a Discord destination if email is not enough.
  2. **Suppression (optional).** A rule `$exception_types` exact `Error` AND `$exception_values` exact `Script error.`, starting at `sampling_rate` 0.95 so 5% stays as a sentinel. It matched 1,045 events in one issue over 14 days. #978 left `Script error.` alone because it cannot be told apart from ours; sampling keeps it visible.
  3. **Replay settings.** Turn off "Capture network body" and "Capture headers" in Session replay settings, so the project setting matches the code.
  4. After the next release with #1216, the old per-page `TypeError` issues can be merged or archived by hand. New events group into one issue.
- After release, build the "Phone share drop" trend from the tracking plan.
- Follow-up candidate: `silent` in the sign-in state, so failed renewals are not counted as `denied`.

What was missing from the task prompt? That #978's grouping had merged as #1216 but was not yet released, and that the alert already notifies by email (only the Discord destination is missing).

PR: (added by the orchestrator)
