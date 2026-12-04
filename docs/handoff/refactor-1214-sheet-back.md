# refactor/1214-sheet-back: Back on the sheet, platform first (issue 1214)

## Built

- `e2e/sheet-back.spec.ts`, on phone (360 px) and wide (1280 px). It pins today's Back handling in what a viewer sees:
  - Back, Close (×) or Escape closes the account sheet and stays on Members, at the same address.
  - After that, Forward does not open the sheet again.
  - One more Back then leaves for Home, so no history step is left over.
  - Two sheets one after the other (account, closed; then Send feedback): Back closes only the second, and one more Back leaves.
  - A sheet over a page opened from a link (`members?m=<uid>`). On a phone, the member's card is the sheet. Back closes it, the address drops `?m=`, Forward keeps it closed, and the next Back leaves. Wide: the pane's Edit info is the sheet. Back closes it, and the pane and `?m=` stay.
  - Unsaved changes on a member's own form (issue 914, "Days you are away" on board/me). Back asks "Discard your changes?" and keeps the sheet, and a second Back does the same. Keep editing keeps the typed date. Escape asks again, and Discard closes the sheet. One Back then leaves for the board.
- `sheet-close.test.ts`: one unit test. A sheet closed another way leaves no entry, Forward over its old entry reopens nothing, and the next sheet's Back closes only that sheet. The other pinned rules already had unit tests: Back closes the top sheet, Forward closes nothing, the entry is put back while the sheet asks, and the refresh cases.
- `Sheet.tsx` and `sheet-close.ts` are unchanged: the platform did not win (Decisions).

## Decisions

- **The platform cannot replace the history entry.** `closedby` and CloseWatcher react to close requests: Escape, and Android's back gesture. The browser's Back button and iOS Safari's swipe are history moves, and neither reaches them. Measured:
  - Bare `<dialog closedby="any">`, opened with `showModal()`, with no history entry of its own, in Chromium 159 and Playwright's WebKit 27.2. History Back leaves the page.
  - A `new CloseWatcher()` is not called on Back, and the page navigates.
  - Firefox would not launch here.
- **In-repo trial.** The history entry was removed and `closedby` added (`any` where the backdrop closes, else `closerequest`). On phone and wide, all 8 Back cases of `sheet-back.spec.ts` failed: Back left the page, also with unsaved changes. Close and Escape (4) passed.
- **No partial design either.** Detecting CloseWatcher doesn't work: desktop Chrome has it, but its Back button is not a close request.
- **The backdrop code stays too.** `closedby="any"` could replace the backdrop-tap code (`onPointerDown`, `onClick`, `outside`, `backdropTap`), but only with a fallback that keeps that code. MDN browser-compat-data 8.1.12 gives:
  - `closedby`: Chrome 134, Firefox 141, Safari and iOS 27.3.
  - CloseWatcher: Chrome 126, Firefox 149, Safari 27.3.
  - Before Chrome 154, and in Firefox, a touch on the backdrop with `closedby="any"` also reaches the element behind it.
  - About 11% of desk views are iOS (D150), so older Safari still needs the fallback. It would add a branch and remove no line. Lines removed: 0.
- **No library (D172 not reached).** The published code of these packages has no `popstate`, `pushState`, `history.back`, CloseWatcher or `closedby`, so none of them handles Back:
  - @radix-ui/react-dialog 1.3.1;
  - react-aria-components 1.23.0;
  - @react-aria/overlays 3.32.1;
  - @react-aria/dialog 3.6.1;
  - vaul 1.1.2.

  The inventory's reading (docs/handoff/docs-946-library-inventory.md) stands.
- Confirmed in both engines: a second Escape refused in `cancel` closes the dialog anyway. This is the "close watcher can skip the cancel" case that `Sheet.tsx`'s `onClose` handles by opening the sheet again.

## Deviations

- The pins check what a viewer sees: the sheet, the heading, the address, and where one more Back lands. The mark is checked only as `history.state.lapSheet` back at 0, which is also true without any entry. The first draft also checked that the mark was 1 while a sheet was open, so any other implementation would have failed it. Those checks were dropped before the platform trial.
- Two sheets open at once, the account sheet with Your settings over it, are already pinned in `desk-account.spec.ts`. The pins weren't added again.

## Verified

- `pnpm vitest related --run lib/brand/components/sheet-close.test.ts lib/brand/components/sheet-close.ts lib/brand/components/Sheet.tsx` (heavy.sh): exit 0. 39 files, 248 tests passed.
- e2e on a fresh build of the final code, local Postgres with the invented seed (heavy.sh): `sheet-back`, `desk` (Members), `board`, `self-report` (board/me forms), `desk-flows` and `desk-account`. Exit 0: 57 passed, 5 skipped (each spec's own project skips), 0 failed.
- Platform trial build (`closedby`, no history entry): `sheet-back.spec.ts` exit 1, with 8 failed and 4 passed. The 8 are the 4 Back cases × 2 widths, all failing because Back left the page or the sheet. The 4 passes are Close and Escape. The first trial run, with the dropped mark checks, also failed 6 cases in `desk-account.spec.ts`. They fail on `history.state.lapSheet`, a check written for today's code.
- Deliberate break on today's code: `release()` without `history.back()`, and Forward without the step back.
  - `sheet-back.spec.ts`: 12 of 12 failed.
  - `sheet-close.test.ts`: 5 of 11 failed, the new test among them.
  - The file was restored and its hash checked.
- `pnpm check` (heavy.sh) on 97a56044: exit 0; 587 test files passed and 5 skipped; 4044 tests passed and 27 skipped.

## Open issues

- Still open from #948: refresh while two sheets are open, close the top one with Back, then press Forward, and both sheets close. Not pinned here, because the task pins behaviour that works today. Fixing it needs a change to the history design, and the platform route doesn't give one.
  - Note 2026-12-04: fixed in fix/sheet-stack-history (issue 1221) by telling a forward step from a back step by the entry's place (the Navigation API), without changing the history design. One history entry for the whole stack was tried first and dropped: see docs/handoff/fix-sheet-stack-history.md.
- Not tested here:
  - Safari's limit of 100 history changes in 10 s (from #948);
  - Android's real back gesture, which Playwright can't send;
  - iOS Safari's swipe;
  - a real iPhone;
  - Firefox, which would not launch.

## Next

- Follow-up: the Back, then Forward after a refresh case above, as its own issue. A design to try is one history entry for the whole stack of sheets instead of one per sheet; the new pins guard it.
- Look at `closedby` again once Safari 27.3 and Chrome 154 are old enough to drop the fallback. It would then replace the backdrop-tap code, about 15 lines.

What was missing from the task prompt? Which e2e spec holds "desk Members" and "board/me forms"; I read them as `desk.spec.ts`, `board.spec.ts` and `self-report.spec.ts`.

PR: (added by the orchestrator)
