# feat/975-shorter-post-settings

Part of #975 (PR A: Posts and "Your line on our posts" in Alliance settings).

## Built
- `app/(private)/_ui/Fold.tsx`: the desk's one fold, moved out of `InsightsMore.tsx` (Insights imports it from here; unchanged for Insights). New optional props: `id`, `labelledBy` (the fold is then a named group) and `wide` (a summary of several lines takes the row, so every ▾ lines up at the end).
- Posts (`PostCatalog.tsx`): one native `<details>` per post, closed at first at every width, never opened by React. The summary has the post name, then its state in words: "On: Every Monday, between 00:00 and 01:15 ST, in #members.", "Off: nothing is posted.", or in yarn "On, but nothing is posted until the leaders’ channel is set up: paste its webhook under Discord, above.". With a change: "Saved: …", then "After you save: …" when the state changes, and "● Not saved yet". It also shows "Title too long: keep it to 80 characters." and a failed save ("Didn’t save. Try again.", "Didn’t save: too many saves…", "Didn’t save: the title is too long.", "Didn’t save: you were signed out."). Inside: what the post contains, the switch, channel, day, title and language, unchanged. The "Next post" figure is gone from inside because the summary now says it.
- Your line (`PostCallouts.tsx`): the same rows. The summary shows the saved line or "No line". With a change, it shows "Saved: <old>" and "After you save: <new>". It also shows "Too long", "Not saved yet" and a failed save. The line is in `<bdi translate="no" class="ph-no-capture">`. Inside: where it goes, the field (named by the summary's post name, `aria-labelledby`), the count and D156's preview.
- Save, the number of changes and the card error stay outside the folds (`SaveRow`). A failed save names the post beside Save ("Weekly thanks: That didn’t save. Try again."), opens that post's fold and focuses its summary. On a 400 it focuses the title or line field instead. The save order and requests are unchanged.
- `SaveRow.tsx`: `FoldNotes` (Not saved yet and the failed save, for both cards) and `rowRefusal`.
- Copy in EN, PT-BR, FR: `save.savedState`, `save.afterSave`, `save.notSavedYet`, `save.failedPost`, `save.rowFailed`, `save.rowRateLimited`, `save.rowSignedOut`, `posts.rowOn`, `posts.rowNoChannel`, `posts.rowTitleTooLong`, `posts.rowTooLong`, `callouts.rowNoLine`, `callouts.rowTooLong`. Removed `posts.preview` and `posts.noChannel`, which are no longer used.
- Tests: `PostCatalog.test.ts` and `PostCallouts.test.ts` updated (closed folds, summary state, warning, title too long, bdi/ph-no-capture). E2E: `desk-posts.spec.ts` opens the fold, checks "Saved:/After you save:/Not saved yet", and adds a save that fails on the later post (Shield-up reminder): it is named beside Save, its fold is open and its summary has focus. `desk-callout.spec.ts` opens the fold, checks the saved and new line in the summary, and checks the summary after a reload.

## Decisions
- "After you save: …" appears only when the state text changes. A change to only the title or language shows "Saved: …" and "Not saved yet".
- On signed out (401), the card keeps the existing signed-out note with its sign-in link, which can't name a post. The post's own summary says "Didn’t save: you were signed out."
- No gap between folds: their rule separates them (needed for the heights below).

## Deviations
- **Your line misses the design review's limits with the audit's worst-case data.** Every one of the 9 posts has a saved line near 120 characters, and the decided design shows each full line. Closed: 1.41 screens (limit 1). One open: 1.76 (limit 1.5). Hiding the line or cutting it would break the decided design or "no cut text". The orchestrator decides whether the limit or the design gives.

## Verified
Real settings page (e2e harness, local Postgres, invented alliance of about 100, the audit's seed), 360 × 800 EN. Before: dev f54cf68e, from the previous agent's baseline. After: final code.
- Posts: 5.45 → closed 0.88, one open 1.61. Your line: 3.90 → closed 1.41, one open 1.76. Dark: same numbers. FR: Posts 0.97 / 1.75, Your line 1.47 / 1.82. 1280: Posts 0.66 / 1.29, Your line 1.09 / 1.38. No sideways scroll, no cut text, every summary ≥ 44 px, no control < 44 px.
- Behaviour, real page:
  - Enter opens a summary and Space closes it.
  - The later post's unsaved change shows "Saved: Off… / After you save: On… / Not saved yet" while closed.
  - Failed first post (500): "This week in the alliance: That didn’t save. Try again." beside Save, fold open, summary focused, one request sent.
  - Title of 81 characters: the server's 400 opens the fold and focuses the title.
  - A real save, then a refresh: all folds closed, with the saved state.
  - Your line, failed later post (429): named, opened, focused.
  - `#post-summary-title` opens its closed fold, and `#callouts` still lands on its card.
  - With JavaScript off, folds open and the fields are visible.
- Deliberate breaks, each restored with its hash checked: a fold that starts open, the warning without yarn, no "Title too long" in the summary, and the line without ph-no-capture. The related tests failed for each.
- `pnpm vitest related` on the changed files: passed. `pnpm check`: see the commit report.

## Open issues
- The changed e2e specs (`desk-posts`, `desk-callout`) were not run locally (budget rule); CI runs them. The same behaviour passed in the real-page run above.

## Next
- Decide on Your line's limit (see Deviations).
- PR B (`feat/975-shorter-thanks`) carries the same `Fold.tsx` move, byte for byte, so the two merge cleanly in either order.

What was missing from the task prompt? Whether the "≤ 1 screen" limit for Your line still holds when the full saved line is shown for every post.

PR: (added by the orchestrator)
