# docs/docs-stay-true: agents fix stale docs (owner, 2026-11-29)

## Built
- CLAUDE.md § Scope: a "Docs stay true" rule. When a doc disagrees with the code, with CLAUDE.md, with a newer decision or with another doc, the agent fixes the stale text in the same PR, or in a small `docs/` PR. This includes docs/IMPLEMENTATION_PLAN.md and docs/SESSION_PLAYBOOK.md, and it counts as in scope. Two kinds of file are records and are never rewritten: decisions are append-only and get a dated amendment, and handoff files get a dated note.
- CLAUDE.md § Handoff: removed "Never edit docs/IMPLEMENTATION_PLAN.md or docs/SESSION_PLAYBOOK.md". The handoff now lists every doc corrected. The `## Next` shape points to the playbook's § A "Handoff contract" instead of "line 173", which was inside the stale copy.
- docs/IMPLEMENTATION_PLAN.md: the old "For Claude Code: read this whole file first, implement phase by phase" banner is replaced by a "Historical" note. It names the sections that other harness files still cite as the reference.
- docs/SESSION_PLAYBOOK.md: a "Historical" note at the top. In § A, "do not edit the plan yourself" becomes "fix stale text in the same PR". § C's old copy of the standing rules was removed; it had drifted from CLAUDE.md ("no charts in v1", the handoff name, "do not edit the plan"). CLAUDE.md is the only copy now.

## Decisions
- The owner said, 2026-11-29: "pode editar e além disso muda essa regra. caso os agentes vejam inconsistências nas informações eles podem e devem editar". It came out of the harness eval (#1007), which found the two files contradicting CLAUDE.md.

## Deviations
- None.

## Verified
- `pnpm check` on the commit. `git grep` finds no remaining "line 173" or "Never edit docs/" outside dated handoff files.

## Open issues
- None.

## Next
- None.

What was missing from the task prompt? Nothing.

https://github.com/daniro-san/LAPTracker/pull/1008
