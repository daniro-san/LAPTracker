# feat/915-admin-index: admin page index, folded to-dos, date words (issue 915)

## Built
- /admin: an "On this page" section under "Needs you": a `PageIndex` with 12 jump links in page order (Status, Run something now, Last rehearsal, KvK opponent, Where we fought, Tracked alliances, Schedule, Alliances, Workspaces, New alliances, Squads read, Discord). Activity is left out because it sits under Alliances and is not rendered when there are no workspaces.
- /admin/changes: the done to-dos are in the desk's `Fold` (`app/(private)/_ui/Fold.tsx`, imported, not copied), closed, with the summary "Done (n)". The open to-dos stay in view.
- Admin dates: `app/_ui/admin/dates.ts` adds `stClock(zone)`, a `Clock` built on `lib/date-words.ts` in English with "ST" after each server time ("Sun, Nov 22, 09:20 ST"), and `utcDay`, which writes UTC calendar days as date words ("Sun, Nov 22"). `adminClock()` in `AdminShell.tsx` is every admin page's clock (it replaces `requestServerClock` on /admin, runs, run, daily run, errors, feedback and changes). The en-GB and ISO dates in Invites, InvitesCard, Workspaces (deletion, tombstone, allowlist), WorkspacesCard, Activity and SquadsCard now use `utcDay`. The Schedule's time zone reads "UTC−2, server time (ST)" and its weekly lines read "every Friday, 20:00 ST". The squads "Next try" line ends in "ST".
- The settings gear shows the Dates order select on public pages only. The admin clock no longer reads the order, so on /admin the select would have done nothing.

## Decisions
- "Count Requests in Needs you" was already done: the `need-requests` row has existed since #637 and gate.test checks it. No change was made.
- The index rows have labels only, with no state. The states are already in "Needs you" directly above it, so showing them again would repeat them.
- The index is a plain `AdminSection`, not a `MarginNote`, because /admin has no margin column.
- `stamp` (which was the full numeric date with the year) is now the date-words line without a year, as the glossary sets out. Admin lists reach back 180 days at most.

## Deviations
- None from the issue. Bare `HH:MM` stays where the line or column already says the day, such as the Status "done 03:00" chip, "Sample 03:00" and the run tables.

## Verified
- `pnpm vitest related --run <changed files>`: 269 files, 2011 tests passed. The final run after the last changes is reported in the agent's report.
- New tests: one in `app/_ui/admin/dates.test.ts` and two in `app/(pages)/admin/gate.test.ts` (the index links every section in page order; the done to-dos sit in a closed "Done (n)" fold). I broke each behaviour once on purpose: index order swapped, fold replaced by a div, "ST" replaced by "server time". Each test failed, and the files' hashes were checked after restoring them.
- Admin e2e (`e2e/feedback.spec.ts`, which covers /admin/feedback): 3 passed, 3 skipped, exit 0.
- Measured page heights at 360 px on the e2e seed: /admin is 12,179 px and /admin/changes is 12,607 px with the fold closed (the issue measured 21,015 px for changes).
- Screenshots at 360 and 1280 px, light and dark: `wt/_shots/915/`.

## Open issues
- The e2e privacy guard (`e2e/fixtures/test.ts`) flags /admin/changes as leaking "a.active" and "b.active". The cause is the RSC payload's row ids reaching 155 and 175, which match the seed's quest-point sentinels. No committed spec visits /admin/changes, so this showed up only with the temporary screenshot spec. It is a false positive in the guard and was not changed here.

## Next
- Follow-up: write the remaining bare admin times (Status chip "done 03:00", sample names) with "ST", if the owner wants ST after every admin time.
- Follow-up: the e2e guard's figure sentinels match RSC row ids on long pages. Exclude the RSC row prefixes, or pick sentinels outside the range of RSC row ids.

Docs corrected (Docs stay true): docs/DESIGN.md (`viewer-settings` on /admin holds Theme only; /admin times are written in date words with ST).

What was missing from the task prompt? That the Requests row already existed in "Needs you", and whether admin should keep the viewer's date-order choice.

PR: (added by the orchestrator)
