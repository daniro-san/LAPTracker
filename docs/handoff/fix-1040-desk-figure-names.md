# fix-1040-desk-figure-names

## Built
- KvK plan picker (after #1039 merged): "Top squad {power}" -> "Top squad (tracker): {power}", "Top squad: not known" -> "Top squad (tracker): not known"; PT-BR "Esquadrão mais forte (tracker): ...", FR "Escouade la plus forte (tracker) : ..."; glossary row "top squad (tracker)".
Copy-only rename so each figure has one name (#1040). No calculation changed.
- "Usual hours" stays the presence-based figure (`usualOf`, Insights "Usual hours in game", member card line).
- The time-zone guess (`daytimeAt`) is now "Daytime where they live" (EN), "De dia onde moram" (PT-BR), "En journée là où ils vivent" (FR). Changed in the Members filter, filter help, filter pill, the roll call team how-to and group title, and the Insights time zones line.
- The roll call's team row says "Main squad might: {v}" instead of "Squad {v}" (PT-BR, FR translated). It does not claim a source: the value may be typed or tracker-written (D117).
- Code: `usualHours` in lib/private/insights-zones.ts renamed `daytimeHours` (it counted the time-zone figure); comments and two test titles reworded.
- docs/GLOSSARY.md: added rows "usual hours", "daytime where they live", "main squad might". None existed before.

## Decisions
- "Late night for them" is kept as the counterpart: it is already accurate.
- Insights zones line is now "Daytime where they live for the most members: {hours} ST, ...".

## Deviations
- PR #1039 (KvK plan picker, branch feat/kvk-plan-opponent-squads) is not in this base. Only the roll call squad label changed. #1039 has since merged; the picker label is changed in the second commit.

## Verified
`pnpm vitest related` on the changed files, then `pnpm check` (results in the report).

## Open issues
- The roll call cannot tell whether a `squadMight` value was typed or tracker-written (D117), so the label names no source. Showing the source is a possible follow-up.
- e2e/desk-insights.spec.ts expectation was updated but e2e was not run.

## Next
- Dictionary key names (`insights.zones.usual.*`, `list.time.day`) still say "usual"; left as keys.

What was missing from the task prompt? Which source the roll call's squad figure uses (typed or tracker-written).

PR: (added by the orchestrator)
