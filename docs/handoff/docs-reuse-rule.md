# docs/reuse-rule: one implementation per thing (owner, 2026-11-29)

## Built
- CLAUDE.md § Engineering: a "Reuse, one source" rule. One thing has one implementation. Search before writing, and a page, figure, rule, query or copy that appears in two places comes from one shared module. "One-time operations" means code used once, so the second use is when the logic moves to a shared module.
- REVIEW.md: a "Reuse" check. A new copy is a should-fix. An old copy the change touches is a note.

## Decisions
- The owner asked for it after `/` and `/events/[id]` drifted apart (#917 added Kills by time to one route only, and #996 fixed it).

## Deviations
- None.

## Verified
- `pnpm check` on the commit.

## Open issues
- None.

## Next
- PR from `refactor/event-route-shared`: one assembly for `/` and `/events/[id]`. It is in progress.

What was missing from the task prompt? Nothing.

PR: (added by the orchestrator)
