# fix/968-date-dependent-e2e

Issue #968: two desk e2e tests failed on some dates around an Origin of Chaos week. Both were wrong tests. The pages follow their rules. Only e2e files and CONTRIBUTING.md changed.

## Built

- **Home (`desk.spec.ts:69`), two causes:**
  - Follow-up's count used `kvkWeek`, which said "the week after the last event" on every day but a Saturday. The page (`afterKvk` over `kvkOf`) counts KvKs only (`isKvkDay`, #806). When the seed's last event is an Origin of Chaos, the newest KvK is the first event, which has nobody to help, so the "After KvK" member is not counted. `kvkWeek` now also needs `isKvkDay(events[1])`. This also fixes the 2 tests in `desk-kvk.spec.ts`, which use the same helper and failed on the same dates.
  - The test expected "Helped the alliance every day" on every day. The page (`steadyOf`) names nobody with fewer than 5 days of reads in the thanks week (`STEADY_READS`, `thanksWeek`), so from Tuesday to Friday the list is empty. `weekLine` now returns `steady` (5 or more reads), and the test expects the line only then, and its absence otherwise. e2e may not import `lib/private` (D71 lint zone), so the 5 is written in `weekLine` with a reference to `STEADY_READS`.
- **KvK recovery day (`desk-insights.spec.ts:509`):** it always took `events[0]` and expected it folded under a newer KvK.
  - It now chooses by `kvksOf` (`isKvkDay`): the oldest KvK whose day after has a read.
  - It is folded only when it is not the newest KvK. Otherwise it is the open section under its `KvK <date>` heading.
  - Its figures come from the new `recoveryOf` in `e2e/fixtures/seed.ts`. This follows the page's `eventOf`: the members in the Start, the End and the compared read. The compared read is the newest read for the newest KvK, or the last recovery read for an older one. When the first event is the newest KvK, the leaver is not counted. The old test counted the leaver on every date.
  - On the Sunday after a KvK that follows an Origin of Chaos week (for example 2026-12-13), no KvK has a recovery read yet. The test then checks that the KvK is shown with no day to open.
- **Another date for e2e (issue step 4):** `E2E_DATE=2026-12-06T15:00:00Z pnpm test:e2e`. `e2e/clock.ts` turns it into one shift (`E2E_CLOCK_SHIFT_MS`) and applies it in these places:
  - **Runner and workers:** the config imports the file, which replaces `Date`.
  - **`next build` and `next start`:** `--import ./e2e/clock.ts` in `NODE_OPTIONS`.
  - **Browser:** an init script in the `guards` fixture.
  - **Database:** `e2e_clock.now()`, `clock_timestamp()`, `statement_timestamp()` and `transaction_timestamp()`, placed before `pg_catalog` in the e2e database's `search_path` before the migrations run.
  - Time still runs. Without `E2E_DATE`, nothing changes: the commands, the setup and the fixture are the same as before.
  - It is documented in CONTRIBUTING.md under "End-to-end tests".

## Decisions

- The page was right in all three causes, so no app code changed.
- The recovery test keeps one test, with 3 page states (older KvK folded, newest KvK open, no recovery day yet). It is not skipped on any date, and every branch checks what the page shows.
- Shifted `Date` copies `UTC` and `parse` as own properties. Next's build wraps `Date` by copying its own property descriptors (`next/dist/server/node-environment-extensions/date.js`). The first try, with inherited statics, failed the build with `Date.UTC is not a function`.

## Deviations

- The issue lists only the Home and recovery tests. The 2 `desk-kvk.spec.ts` tests had the same `kvkWeek` cause, and they are fixed by the same change.
- The recovery test also failed on dates the issue did not list: 2026-12-13 and 2026-12-16 (the week after an Origin of Chaos, when `events[0]` is the Origin of Chaos). This was reproduced on the old test.

**Docs stay true:**
- CONTRIBUTING.md said the suite "refuses to start" within 10 minutes of 02:00 UTC. `e2e/global-setup.ts` waits until 10 minutes after it, so the text now says that.
- A desk.spec.ts comment said that the server's clock cannot be moved. It now names `E2E_DATE`.

## Verified

- **Reproduced on origin/dev c8f0507a's tests** with `E2E_DATE`:
  - 2026-12-06 15:00Z: Home failed on "3 members to look at" (the page shows 2). desk-kvk failed (2 tests). The recovery test timed out on the `KvK Sat, Nov 28` summary, which is the open newest KvK.
  - 2026-12-02 15:00Z: Home failed on "Helped the alliance every day" (missing; the week had 2 reads). The other tests passed.
  - 2026-12-13 15:00Z: the recovery test failed on the `KvK Sat, Dec 5` summary. That day is an Origin of Chaos and is not shown.
  - 2026-12-16 09:00Z: Home and the recovery test failed.
- **The clocks moved:** with `E2E_DATE=2026-12-16T09:00:00Z`, `now()` and `clock_timestamp()` in `lap_e2e` read 2026-12-16 06:00 −03, while `pg_catalog.now()` read the real time. A throwaway spec, deleted afterwards, read the browser at 2026-12-09T15:00:07.727Z and the worker at 2026-12-09T15:00:07.731Z for `E2E_DATE=2026-12-09T15:00:00Z`.
- **The 3 changed specs** (Home, recovery, both desk-kvk tests), phone and wide (8 tests per run), at 03:00Z and 15:00Z: all 40 runs passed 8 of 8. The dates were 2026-12-01, 02, 03, 05, 06, 07, 08, 09, 10, 11, 12, 13, 14, 16, 19, 20 and 21, and 2027-01-02, 03 and 04.
- **The full suite, phone and wide:** 146 passed, 11 skipped and 0 failed in each of 15 runs. The 11 skips are the per-project `test.skip`s, not dates. The runs were:
  - the real date, 2026-11-30;
  - Origin of Chaos: Sat 12-05, Sun 12-06 and Mon 12-07 at 15:00Z; Sat 2027-01-02 and Sun 01-03 at 15:00Z; Mon 01-04 at 03:00Z;
  - normal KvK: Sat 12-19, Sun 12-20 and Mon 12-21 at 15:00Z; Sat 12-12 at 15:00Z and Sun 12-13 at 03:00Z;
  - mid-week: Wed 12-02 at 03:00Z, Wed 12-09 at 22:30Z and Wed 12-16 at 15:00Z.
- `pnpm vitest related` on the changed files: 1 file, 3 tests passed. `pnpm check` on the final code: 3,565 passed and 27 skipped. The first run had 1 failure: `lib/queries/kills.test.ts`, which this branch does not touch, hit its 120 s limit at a load average of about 22. That file passed alone (13 of 13), and the second full run passed.

## Open issues

- Not run: the iPhone (WebKit) project with `E2E_DATE`, and CI with `E2E_DATE` (CI does not set it).
- **Other tests that depend on the date:** these take a branch or a figure by the day, and they now pass on every date above.
  - `desk.spec.ts` Home: the appreciation nudge on Sunday and Monday, the thanks list (5 reads) and the Follow-up count (`kvkWeek`).
  - `desk-kvk.spec.ts`: both tests (`kvkWeek`).
  - `desk-insights.spec.ts`: the recovery test, and the pulse weeks (`mondayOf`).
  - `board.spec.ts:51`: the week's reads.
  - `isolation.spec.ts`: the KvK map tests (`kvksOf`).
  - Every spec that takes dates from `calendarOf(seededAt())`.

## Next

- Optional: a daily or weekly CI run with `E2E_DATE` set to the next Origin of Chaos Sunday, so a new date-dependent test is found before that week.

What was missing from the task prompt? A way to move the server's and the database's clocks. The #936 date runs did not record their method, so it was built here as issue step 4.

PR: (added by the orchestrator)
