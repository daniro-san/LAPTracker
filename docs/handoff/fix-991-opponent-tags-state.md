# fix/991-opponent-tags-state

## Built
- /admin KvK opponent form: a "Saved tags:" line (the stored tags, or "none") above the suggestions. When the ticked and typed tags or the server differ from what is saved, a "Not saved yet" notice shows and Save opponent turns primary. Nothing is saved without the Save press.
- A note on the card for a KvK with a saved server (`app/_ui/admin/kvk-tags.ts`, `readsNote`):
  - no tags, before the Start: "No tags are saved, so the Start at 10:00 ST will not read this opponent. ..."
  - no tags, from the Start on: "No tags were saved, so the opponent wasn't read for this KvK."
  - tags saved, before the Start: "N tags saved. The Start reads them at 10:00 ST."
  - after the Start: "N tags saved. The Start read R of them.", or "... has not read any of them".
- The fixed "Nothing read yet: the Start reads the tags at 10:00 ST." line is gone; the Reads list shows only when there are lines.
- Home's "Needs you" list: a "KvK opponent" row (links to #kvk) when the next KvK is within 24 h and its opponent server has no saved tags (`kvkWithoutTags`).
- `adminKvk` rows carry `startAt` (the Start's time on the war's day, from `SNAPSHOT_BEFORE`).

## Decisions
- Kept the suggested chips ticked by default (existing behavior, D155) and made the unsaved state loud instead of unticking them: one press of Save still saves the 15 suggestions.
- "After the Start" means from `SNAPSHOT_BEFORE` on the war's day, not the existence of a Start run row.
- The Needs-you row asks only for an opponent server with no tags; a KvK with no opponent saved at all is not warned about.
- Notice tone `fail` is used for the warnings (the Notice has no warning tone).

## Deviations
None. No collector, route or upstream change: the Start already reads no tag when none are saved; a test now pins it.

## Verified
- `pnpm vitest related --run` on the changed files: 231 files, 1654 tests passed.
- New tests: draft states (none, saved, unsaved) and the note before and after the Start (`app/_ui/admin/kvk-tags.test.ts`), `kvkWithoutTags` (`lib/queries/admin-kvk.test.ts`), the Needs-you row, and no opponent call with a server and no tags (`lib/collector-opponent.test.ts`).
- One deliberate break per rule, each failed its test and was restored: unsaved state, after-Start message, 24 h window, tag check in `kvkWithoutTags`, the Needs-you row, a collector that reads with no tags.
- 360 px light and dark screenshots from the local dev server with invented data (server 324, three suggested tags).

## Open issues
- The form's React state itself has no component test (the suite runs `*.test.ts` in node); its logic is in `kvk-tags.ts`.

## Next
- A Needs-you row for a KvK with no opponent saved at all (follow-up, not asked).
- Patch note on /admin/changes before the next release-prepare.

What was missing from the task prompt? Nothing.

https://github.com/daniro-san/LAPTracker/pull/997

## Note 2026-12-04
The first `## Next` follow-up ("A Needs-you row for a KvK with no opponent saved at all") is done in `fix/930-no-opponent-home-row` (issue 930): `kvkOpponentGap` replaces `kvkWithoutTags` with the same 24 h window, and Home's "Needs you" shows a `need-kvk-none` row. See `docs/handoff/fix-930-no-opponent-home-row.md`.
