# fix/sheet-stack-history: Back then Forward after a refresh with two sheets open (issue 1221)

## Built

- `e2e/sheet-back.spec.ts`: a new test, on phone and wide. Members, account sheet, Your settings over it, Save the name as it is, which runs `router.refresh()` with both sheets open. Then:
  - Back closes Your settings and keeps the account sheet.
  - Forward closes nothing: the account sheet stays open, and the mark is 1.
  - Back closes the account sheet. One more Back leaves for Home.
- `lib/brand/components/sheet-close.ts`: `sheetHistory(history, place)`. `place` is the current entry's place in the history, `navigation.currentEntry.index` where the browser has the Navigation API, else undefined. `popped` compares it with the place it last knew. A step to a later place is a forward step. A forward step onto an entry with fewer sheets than are open closes nothing and is stepped back off, as a forward step onto a higher mark already was.
- `sheet-close.test.ts`: the fake history's index is passed as the place. One new test covers the issue's case.

## Root cause

Each open sheet has its own history entry, marked `lapSheet: <sheets open>`. `router.refresh()` replaces the current entry's state with Next's own, without the mark (Next's `HistoryUpdater` keeps no custom state on a refresh). With two sheets open, the refreshed entry is the top sheet's, now unmarked. Back leaves it, and the code cannot put the mark back on an entry it has already left. Forward then lands on it, reads 0 sheets while 1 is open, and takes it as a Back, so it closes the account sheet too.

## Decisions

- **One history entry for the whole stack (the issue's proposal) was built and dropped.** It fixed the bug and passed every pin in `sheet-back.spec.ts` and `desk-account.spec.ts`. It failed one pinned case on the phone: `desk-flows.spec.ts` "Member facts: a Troops edit … stays after a reload".
  - On a phone the member card is a sheet, and `open-member.ts` writes `?m=` on its entry without telling Next.
  - Saving the facts editor (a second sheet over the card) runs `router.refresh()`, and the refresh writes Next's last known address (without `?m=`) onto the current entry.
  - With one entry per sheet, closing the editor steps Back onto the card's entry. That popstate tells Next the address with `?m=`, so the refresh keeps it.
  - With one shared entry, nothing steps, so the refresh drops `?m=` and a reload no longer opens the card.
  - Putting the address back would mean tracking the entry's URL across Next's refresh timing. That is more code and more fragile than the fix here. The commit was 03e300b2 (not on the branch).
- **Telling Forward from Back by the entry's place.** This is the platform's own answer, about 10 lines, and keeps the history design and every pinned behaviour. Chromium has had the Navigation API since version 102, and the Playwright Chromium used here has it. I did not check which Safari and Firefox versions ship it. Where it is missing, `place` is undefined and the code behaves as before, bug included.

## Deviations

- None in scope. The issue proposed one entry per stack. The task allowed another fix when that one breaks a pin, and it did.

## Verified

- New e2e test on unfixed code (f0323bd6 plus the test), fresh build, local Postgres with the invented seed, through heavy.sh: exit 1, 2 failed (phone, wide). Both failed at the Forward step: the mark was 0, not 1, and no Account dialog was left in the page snapshot.
- Deliberate break: removing `|| (forward && depth < open.length)` fails the new unit test (1 failed, 11 passed). The file was restored, and its shasum matched.
- `pnpm vitest related --run lib/brand/components/sheet-close.ts lib/brand/components/sheet-close.test.ts` (heavy.sh): exit 0, 39 files, 247 tests passed.
- e2e on a fresh build of dada22b7 (heavy.sh): `sheet-back`, `desk`, `board`, `self-report`, `desk-flows`, `desk-account`. Exit 0, with 59 passed, 5 skipped (each spec's own project skips) and 0 failed. The new test passed on phone and wide.
- `pnpm check` (heavy.sh) on 8e74004c: exit 0. 589 test files passed and 5 skipped; 4057 tests passed and 27 skipped.
- The one-entry trial (03e300b2), same six specs: exit 1, 58 passed and 1 failed (the desk-flows phone case above).

## Open issues

- Not tested: WebKit (`iphone` project, E2E_WEBKIT=1), a real iPhone, Firefox, Android's back gesture.
- Browsers without the Navigation API keep the bug.
- Already known (docs/handoff/fix-member-card-close.md): a `router.refresh()` with only the member card open drops `?m=` from the phone's address. Unchanged.

## Next

- No follow-ups needed for this issue.

What was missing from the task prompt? Nothing blocking. The task named one entry per stack only as an example, and its stop rule covered the case where that design broke a pin.

PR: (added by the orchestrator)
