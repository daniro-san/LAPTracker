# Patch notes for v5.73.0

## Built

- The v5.73.0 entry in `lib/patch-notes.ts`, with an officer note in EN, PT-BR and FR for the new header.
- Two owner steps: the PostHog source-map key (#979) and the Grace window (#951). The first replaces an older step that was marked done. The last two production builds could not upload source maps because the key is missing `error_tracking:write`.

## Decisions

- Minor bump, because the release has new features.
- #934, #938, #947, #952 and #965 change only decisions and rules, so they are listed without a line.

## Deviations

- None.

## Verified

- The tests related to `lib/patch-notes.ts` and the type check passed locally. The full `pnpm check` runs in CI, because the shared queue for heavy checks was full.

## Open issues

- No fluent speaker has checked the PT-BR and FR text.
- If another PR merges before the release, add its line and number first.

## Next

- Run release-prepare with a minor bump after 14:00 Brasília time on 2026-11-29. Migration 0097 (#942) runs with the deploy.
- #955: nobody presses Before or runs `tick.yml` with `phase=before` until the new version has served production for 2 minutes.
- After the deploy, check the smoke run, the pages, the build's source-map lines and PostHog's symbol sets. A build log that says "uploaded" does not prove that PostHog has the files.

What was missing from the task prompt? Nothing.

PR: (added by the orchestrator)
