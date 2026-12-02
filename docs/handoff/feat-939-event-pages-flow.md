# feat-939-event-pages-flow — results near the top, filters without a reload

Closes #939. Branch cut from `origin/dev` at `f6300c84`.

## Built

This branch ports the unmerged `feat/939-event-results-nav` (7 commits, 2026-11-28, built on #931 before #931's review fixes) onto current dev, and adjusts it to what dev changed since.

- **Result links** near the top of the event page and `/` (one assembly), the event's alliance page and the player page (`ResultLinks`, `EventResults`, `AllianceResults`, `JumpLink`). Title "KvK results" or "Event results", or "KvK so far" or "Event so far" while there is no End. One framed button per section the page has: Kills by time, Biggest changes, War turnout, Kill share, Server pulse. The player page has one link to "Through the event". They replace the status strip's two jump links and #931's link in the live strip.
- **Filters in place** (`QueryForm`, `InPlaceLink` in `app/_ui/InPlace.tsx`, with `useRouter`, `useTransition` and `useLinkStatus`): Kills by time's quick ranges, From/To, name search and pages; the alliance member list's range, nearest reading and "×"; "Through the event"; Compare, Merge and Member flow. Without JavaScript they stay a GET form and a link. The address changes, so links and Back work.
- From the old branch, also: late answers keep newer choices (`query-fields.ts`), an offline change keeps the page and offers "Try again" (`OfflineNotice`), one screen-reader announcement per change (`Announce`), and Biggest changes opens on the first tab with rows (`firstTab`).
- Seven strings in `lib/copy-live.ts` (spread into `lib/copy.ts`), in all 17 languages, from the old branch's translate-copy run. `i18n-check`: 17 languages up to date.

Changes made in this port:

- `/` now has Kills by time, so its result link points to the section on the same page. The old branch's "open the event page from `/`" path was removed.
- `InPlaceLink` passes `data-view-control` on, so quick ranges still count as `public_view_changed` (#1064).
- dev's `member-range.ts` uses the new `missingNotes` signature. dev's `NotCounted` list, `LivePage`, `KeepPlace` and `endShown` are kept.
- The Kills by time pager moved from `KillsByTime.tsx` to `RangeForm.tsx` as `RangePager`, because `KillsByTime.tsx` reached the 400-line lint limit. The line in "Through the event" that names the biggest change is now its own component (`Biggest`), because the function reached the 80-line limit.
- `window-views.test.ts` and `event-gains-range.test.ts` (newer than the old branch) now stub `useRouter`, which the in-place controls call.
- The #931 e2e test now accepts either "KvK so far" or "Event so far", since which one shows depends on the day the suite runs.

## Decisions

- D171 (from the old branch) holds the design choice: a row of section links, not one "KvK summary" link. There is a dated amendment for this port: `/`, `data-view-control`, the read counts and the review.
- I reused the old branch instead of rebuilding, because it had a recorded UX review and fixes. The orchestrator's prompt did not mention it.

## Deviations

- The task asked for the strings in `lib/copy.ts`. They are in `lib/copy-live.ts`, which `lib/copy.ts` spreads into `ledger`, as the neighbouring live strings are.
- The glossary files of de, nl, th, tr and zh-CN were reformatted by Prettier while the conflicts were resolved: 570 lines changed in all. Only one or two rows per language are new.

## Verified

All runs used invented data, a production build, my own Postgres (port 54391) and Playwright with Chrome.

- `pnpm vitest related --run <32 changed files>`: exit 1 at first, with 8 failures in two dev tests whose `next/navigation` mock had no `useRouter`. After the stub, the two files pass (30 tests). On `76358d03`: `vitest related` over 34 changed files, exit 0 (265 files, 1,984 tests); `pnpm check`, exit 0 (3,781 passed, 27 skipped; i18n: 17 languages up to date).
- `e2e/public.spec.ts`, phone (360 px) and wide (1280 px), on a fresh build of `76358d03`: 28 passed, exit 0 (32 with the temporary shot spec, which is not committed).
- New tests, one per behaviour, each seen to fail on a deliberate break and pass again after the file was restored (same hash):
  - e2e "an event's results are one tap from the first screen": the Kills by time link ends inside the first screen at both widths, is at least 44 px high, and one tap brings "Server kills by time" into view. Break: `EventResults` not rendered → fails at both widths.
  - e2e "Kills by time's name search changes the page in place": no document request, a window marker survives, `kills_q` is in the address, and a reload of that address shows the same search. Break: `QueryForm` submits natively → fails at both widths (one document request recorded).
  - `query-fields.test.ts` (late answers): break `fieldsToSet` to set every field → 2 of 4 fail.
  - `mover-tabs.test.ts` (first tab): break `firstTab` → 1 of 2 fails.
- **Database reads**, statements in the Postgres log per step, dev at `f6300c84` and this branch on the same seed:

  | Step | dev | branch |
  | --- | --- | --- |
  | `/`, warm full load | 115 | 115 |
  | `/`, name search by the form | 45 (a new document) | 1 (in place) |
  | Alliance page, warm full load | 37 | 37 |

- **Design review** (one agent, three personas: a new visitor on a phone, a war lead, an adversarial designer), on the shots in `wt/_shots/939/` (`after-*-{360,1280}-{light,dark}.png`, and `after-home-after-tap-*`): **APPROVE**, no must-fix. First glance on `/` at 360 px: "Kills by time", sure 4 of 5. One should-fix asked to confirm the player link's 44 px tap area. It has `min-h-11` (44 px), so nothing changed.
- Without JavaScript, Back and the offline notice: checked on the old branch on 2026-11-28 (see D171). I did not repeat them on this port, apart from the e2e's reload of a shared address.

## Open issues

- Not tested: Safari or an iPhone, real Vercel latency, and the War turnout and Kill share links, because the e2e seed has neither section.
- A warm full load of `/` runs 115 statements on both dev and this branch. This is not new, but it looks high for a cached public page.
- Two pagers exist: `app/_ui/Pager.tsx` (/alliances, /events) and `RangePager` (Kills by time), with the same English words under two copy keys. This was already the case before this branch.
- The header's skip link is still a plain `#` link (see D171).

## Next

- Follow-ups from the design review (should-fix, not in this issue): the "Last updated" chip looks like a button next to the result links; the START → END line sits above the result links on the alliance page and below them on the event page; the alliance page mixes text jump links ("Across events ↓") with the framed result buttons.
- Look at why a warm `/` load runs 115 statements.
- Merge the two pagers into one, if the owner wants the same pager everywhere.

What was missing from the task prompt? That an unmerged branch for this issue (`feat/939-event-results-nav`, with D171 and a UX review) already existed.

PR: (added by the orchestrator)
