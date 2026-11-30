# fix-1040-desk-figure-names

## Built
Copy-only rename so each figure has one name (#1040). No calculation changed.
- "Usual hours" stays the presence-based figure (`usualOf`, Insights "Usual hours in game", member card line).
- The time-zone guess (`daytimeAt`) is now "Daytime where they live" (EN), "De dia onde moram" (PT-BR), "En journée là où ils vivent" (FR). Changed in the Members filter, filter help, filter pill, the roll call team how-to and group title, and the Insights time zones line.
- The roll call's team row says "Main squad might (typed by officers): {v}" instead of "Squad {v}" (PT-BR, FR translated).
- Code: `usualHours` in lib/private/insights-zones.ts renamed `daytimeHours` (it counted the time-zone figure); comments and two test titles reworded.
- docs/GLOSSARY.md: added rows "usual hours", "daytime where they live", "main squad might". None existed before.

## Decisions
- "Late night for them" is kept as the counterpart: it is already accurate.
- Insights zones line is now "Daytime where they live for the most members: {hours} ST, ...".

## Deviations
- PR #1039 (KvK plan picker, branch feat/kvk-plan-opponent-squads) is not in this base. Only the typed label changed. The "Top squad (tracker)" label is not added; add it in #1039 or a follow-up once it merges.

## Verified
`pnpm vitest related` on the changed files, then `pnpm check` (results in the report).

## Open issues
- The `squadMight` fact can also be written by the tracker's nightly squads read (D117), so "typed by officers" is not true for every value. The roll call cannot tell the source today. Decide whether to show the fact's source or drop "typed".
- e2e/desk-insights.spec.ts expectation was updated but e2e was not run.

## Next
- Add "Top squad (tracker)" to the KvK plan picker when #1039 lands.
- Dictionary key names (`insights.zones.usual.*`, `list.time.day`) still say "usual"; left as keys.

What was missing from the task prompt? Which source the roll call's squad figure uses (typed or tracker-written).

PR: (added by the orchestrator)
