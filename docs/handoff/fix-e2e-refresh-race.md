# fix/e2e-refresh-race

Part of #936 (its e2e failure on the Calendar test). Covers #969 item 5. Tests only: no app code changes.

## Built
- `e2e/fixtures/test.ts`:
  - `answered(page, guards, path, step)` runs a step (a tap, a Back), waits for the page's own answer from `path` that the step starts, then waits for the guards' read. It moved here from `desk-account.spec.ts`, so there is one copy. It now skips link prefetches (`next-router-prefetch`), so a prefetch of the same address cannot end the wait.
  - `leave(guards, go)` is how these tests leave a page: the reload, goto or Back runs only after `guards.readAll()`.
  - `guards.readAll()` now also waits until every document, fetch and XHR request so far has ended. It repeats while new requests or answers start. Before, it waited only for answers already received. It checks the same answers as before, so the guard is not weakened.
- Tests that now wait for their step's answer and leave through `leave`:
  - `desk-calendar.spec.ts`: Save, both deletes and Undo each wait for the Calendar's refresh (`answered`). Both reloads use `leave`.
  - `desk-insights.spec.ts` "a week of the pulse": "All weeks" waits for the Insights answer, and the last goto uses `leave`.
  - `public.spec.ts` "the server pulse" and "the fight clock": "All intervals" and "Close" wait for their answers, and the last goto uses `leave`. "The home page shows the last event's ledger": its goto to `/events/<id>` uses `leave`.
  - `self-report.spec.ts` (#969 item 5): Send waits for the Me page's refresh. "Put on the card" waits for the card's read again (`/api/w/<slug>/members/<uid>`). Every reload and goto uses `leave`.
  - `desk-account.spec.ts`: its six `readAll()`-then-leave pairs, its loop's goto and its last Back now use `leave`. They behave as before.

## Decisions
- **Why readAll waits for open requests.** With `answered` and `leave` alone, the Calendar, Insights and self-report tests passed every hold and delay. The server pulse and fight clock tests still failed with every answer delayed by 400 ms, and the pulse test by 150 ms. In the trace, a link's tree prefetch ends and Next starts the full prefetch of the same link within a millisecond. `readAll()` had just resolved on the old answers, so the goto 2 to 15 ms later cut off the new ones (ERR_ABORTED). Answers alone cannot cover a request that has not answered yet, so `readAll()` also waits for requests that are still open.
- **Only documents, fetches and XHR requests count.** Images, fonts, scripts and styles are not scanned and could keep the wait open for nothing. No browser request in the app is meant to stay open: the only WebSockets are the database driver's, on the server. A request that never ended would make the test fail at its time limit, not pass.
- **#969 item 5's case is self-report.** In the #966 review, the two Saturday failures were `public.spec.ts:367` (now the server pulse test, already one of the four) and `self-report.spec.ts:21`, whose lost answer was the member card's read `/api/w/irt/members/<uid>`. I took that read as the fifth case.
- **The home page test was fixed too.** The goto added by #996 and #1001 failed the first full run on phone and wide, with the same race, in a test this branch had not changed. The orchestrator's #936 comment allows fixing tests with the same proven problem.
- `savedAndRefreshed` was not changed. The tests fixed here use `answered` instead.

## Deviations
- None from the forbidden list: unreadable answers still fail a test, and there are no retries, fixed waits, longer timeouts or skips. The guards' `readAll()` changed, but only by waiting for more.

## Verified
All runs used invented data, my own Postgres, ports and build, with the shared queues. "Held" means the server sent every byte of an answer and held only its end, using the old race agent's preload, unchanged except for the leak option.
- **Calendar, 10 runs on phone and 10 on wide in each case, on e020a449:** nothing held passed 20 of 20. The refresh after Save, the first delete, Undo and the final delete, each held 1.5 s or until the next page load, passed 20 of 20 each. On dev at a568605e, each of the four failed 20 of 20 (from #936).
- **Every RSC and JSON answer delayed 400 ms, then 150 ms**, for Calendar, Insights pulse, server pulse, fight clock and self-report, 3 runs per width (self-report is phone only): 27 of 27 passed at each delay, on e020a449. The home page test, 3 runs per width at each delay, on f040a4eb: 6 of 6 passed at each delay.
- **Self-report, the card's read held 1.5 s, 3 phone runs:** on e020a449, 3 of 3 passed. With dev's copy of the spec on the same build, 3 of 3 failed with "unreadable answer" for `/api/w/<slug>/members/<uid>`.
- **One deliberate leak:** the hold preload added another alliance's seeded map X (`a.x`) to the Calendar's refresh after the final delete, uncompressed. On e020a449, both widths failed with `a.x in …/w/msh/calendar?week=…`. A first attempt passed because `next start` gzips its answers and the added row was dropped. That run was not counted.
- **Full e2e (phone and wide):** on e020a449, 126 passed, 11 skipped and 2 failed. The 2 failures were the home page test, fixed in f040a4eb. On f040a4eb: 128 passed, 11 skipped, none failed, none unreadable.
- `pnpm check` on the final commit: run by this agent on the commit that adds this file; the result is in the agent's report.
- Not run: WebKit (`E2E_WEBKIT=1`), which only runs `desk` and `desk-account`. GitHub CI has not run yet.

## Open issues
- **`isolation.spec.ts:252` ("a's desk") timeout, cause not found.** The test reads 17 desk addresses through the API, then opens 16 of them in the browser, all inside one 30 s test, so its time grows with server load. On this branch it took 3.7 s alone, 5.1 s in one full run (load average about 28) and 14.9 s in another (about 20), all on a weekday clock, so the same test varies about fourfold with load. #969 saw about 37 s in a full run with the clock set to Saturday, and 14.2 s alone. The Saturday clock was not tried here. If it happens again, record the time of each address in the test before changing anything. The limit was not raised.
- An answer that starts after a test's last step and is still open when the test ends is not checked. This is unchanged.

## Next
- Follow-ups for #969:
  - Other places that leave a page with no wait for their answers still exist (the old race agent's list: `desk-callout` 52, 57 and 80, `desk-flows`, `desk-key`, `desk-notice`, `desk-posts`, `feedback`, `desk-insights` 287, `desk` 348 to 427, `public` 180). None has failed. They could move to `answered` and `leave` when a test fails there, or as one sweep.
  - `savedAndRefreshed` can end on a link prefetch of the same address, and does not wait for the guards' read. It and `answered` now do almost the same job. Merge them in one change across their callers.
  - `isolation.spec.ts:252`: see Open issues.

What was missing from the task prompt? Nothing blocked the work. It did not name the test behind #969 item 5, and it did not say that `next start` compresses answers, which matters when a leak is added at the HTTP layer.

https://github.com/daniro-san/LAPTracker/pull/1014
