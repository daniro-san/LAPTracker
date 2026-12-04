# fix/930-no-opponent-home-row

## Built
- /admin Home's "Needs you" has a new row, `need-kvk-none` ("KvK opponent": "No opponent saved for {day}: the Start won't read one", linked to `#kvk`). It shows when the next KvK is within 24 h and no opponent is saved for it.
- `kvkOpponentGap` (`lib/queries/admin-kvk.ts`) replaces `kvkWithoutTags`. It applies one window rule: the next KvK (`nextKvk`), before the war, within 24 h. It returns `{ at, server: null }` when no opponent is saved, `{ at, server }` when the server is saved with no tags, and null otherwise.
- `needsYou` (`app/_ui/admin/needs-you.ts`) takes `kvkOpponent` instead of `kvkNoTags`. Each case has its own row and its own copy:
  - `need-kvk-none` uses `kvkNone`, which is new;
  - `need-kvk` uses `kvkNoTags`, which is unchanged.
  - Both use the same label and link. Only one of them can show at a time.

## Decisions
- The panel kept D155 as it is: suggested tags are still never saved automatically. This row is the cheaper safeguard instead.
- The window is #997's: from 24 h before the next KvK's war time (`event_at`, 12:00 ST) until that war time. It isn't measured from the Start (10:00 ST), so the row first shows 22 h before the Start.
- The `need-kvk-none` row comes before `need-kvk`, so the order stays the same if the two ever show together.
- No translation: /admin copy is English only (D48), and `lib/copy-admin-needs.ts` isn't in the translated public strings.

## Deviations
None.

## Verified
- `heavy.sh pnpm vitest related --run` on the 6 changed files: exit 0, 286 files, 2184 tests passed.
- New tests, one per behaviour, each proven with one deliberate break:
  - `kvkOpponentGap` returns `server: null` with no opponent, and null outside 24 h. Break: `if (!o) return null`. That test failed, 1 of 8 in the file; restored, hash matches.
  - The `need-kvk-none` row: id, label, copy, link and attention. Break: the state forced to null. That test failed, 1 of 8 in the file; restored, hash matches.
- The existing #991 tests were renamed to the new names, and still pass.
- `heavy.sh pnpm check`: see the report.

## Open issues
- Issue 930's last check is time-gated: confirm that `kvk_reads` fills at the 2026-12-12 Start and End once the tags are saved. Production (read-only, 2026-12-04) has no `kvk_opponents` row for 2026-12-12 yet, so this row will show from 2026-12-11 14:00 UTC unless an opponent is saved first.

## Next
- Confirm on 2026-12-12 that `kvk_reads` has `before` and `after` rows for that KvK's opponent, then close #930.
- Patch note on /admin/changes before the next release-prepare.

What was missing from the task prompt? Nothing: the window and the module came from #997.

PR: (added by the orchestrator)
