# The KvK map's time is the tracker's (D163 amendment 2026-11-28g)

## Built

- D163 amendment 2026-11-28g, which replaces the Time rule of 2026-11-28f.
- `.claude/rules/private.md`: `lib/repo/event-readings.ts` in its paths, and a pointer to 2026-11-28g. No code changes.

## Decisions

- **Orchestrator:** the label and the rules for its time. The review of PR 936 found that the stored time is when the tracker last updated the data, not when we read it. This makes the label match the data, and follows the owner's direction to make it clear on screen.

## Deviations

- None.

## Verified

- Docs only. Prettier was run on the changed files. CI checks the formatting of docs-only PRs.

## Open issues

- None.

## Next

- PR 936 uses the new label in EN, PT-BR and FR.

What was missing from the task prompt? Nothing.

PR: (added by the orchestrator)
