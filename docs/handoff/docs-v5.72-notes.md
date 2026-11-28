# Patch notes for v5.72.0

## Built

- The v5.72.0 entry in `lib/patch-notes.ts`.

## Decisions

- Minor bump, because the release adds features.
- #925 and #933 change only decisions and rules, so they are listed without a line.

## Deviations

- None.

## Verified

- `pnpm check` passed (2,467 tests) before #933 was added to the PR list. The patch-notes tests passed again after that. CI runs the full check.

## Open issues

- Merge only after #917 is on dev. If #917 does not make this release, remove its line and its number first.

## Next

- Run release-prepare with a minor bump, then check the smoke run, the site, the new KvK times and the discovery read (#789).

What was missing from the task prompt? Nothing.

PR: (added by the orchestrator)
