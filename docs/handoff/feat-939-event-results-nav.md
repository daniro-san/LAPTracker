# feat-939-event-results-nav — results near the top, filters without a reload

Closes #939. Built on #931 (`a3a08796`).

## Built

- **Links to the results** near the top of the event page, `/`, the event's alliance page and the player page. They list only sections that exist. From `/`, Kills by time opens the event's own page. Seven new strings, in 17 languages (translate-copy; four were sent back for wrong meanings: es, pl, ko, ru). "War turnout", "Server pulse" and "Members" reuse existing strings.
- **Filters in place:** `QueryForm` and `InPlaceLink` (`app/_ui/InPlace.tsx`), with no new dependency. `RangeForm` works in both of its uses, the server section and the client member list.
- **Fewer reads:** the links in the Kills by time lists are no longer prefetched.

Which filters and pickers loaded a new page:

| Control | Before | Now |
| --- | --- | --- |
| Kills by time, server: quick ranges, From/To, name search | loaded | in place |
| Kills by time, server: pages | in place, but could scroll and were prefetched | in place, scroll kept, not prefetched |
| Alliance member list: quick ranges, From/To, nearest reading, "×" | loaded | in place; the name search is kept |
| Player: "Through the event" | loaded | in place |
| Compare, Merge, Member flow: forms | loaded | in place |
| Compare and Merge: ⇄ | already a router link | in place, scroll kept, fields checked after a swap |

Not changed, with the reason:

- `/players` search (`PlayerSearch`) and the growth card's 7, 30 and 90 days already change in place. I read the growth card's code but did not test it. I did not test or change the other router links that change their own page, such as Day by day's older days and the alliance history filters; they load no document.
- The desk's and /admin's filters are not public. The header's language, time and theme settings are not filters.
- Links that open another page stay normal links: `/`'s Kills by time, the header, the ledger rows and "Alliance page".

## Decisions

D171 has the two designs, the three agents' answers, the test's limits and the reasons. In short: a row of section links, not one "KvK summary" link.

## Deviations

- "Scroll stays put" also applies to Kills by time's pages, as the issue says, so the reader stays at the pager at the end of the list.
- On the alliance page, the results link "Kills by time" is meant to move to the member list.
- The nearest-reading link and the "×" disappear once used, so the focus cannot stay on them. I did not test either one in the browser.
- `TopStatus` lost its two jump links, and #931's link in the live strip was removed. The new links replace all three. No anchor was removed or renamed.
- #931's e2e test now uses the new link. No other test was added, because the task asked for checks in a real browser.

## Verified

Invented data, a production build, my own Postgres and ports, playwright-core with system Chrome. The no-network preload logged no outside host when I checked; I did not check its log after every run. Screenshots are in the session's scratchpad, in `nav-939` next to `live-931`.

- **No new document.** At 360 px, in light mode, I used the event page's quick ranges, From/To, name search and pages; the alliance page's results link, quick range and From/To; Compare's swap and submit; Merge's submit and swap; Member flow; and "Through the event". Each made 0 document requests and stayed in the same document.
  - I measured scroll on the event page, on the alliance page and in "Through the event". It did not move, except for the results link. I did not measure it for Compare, Merge or Member flow.
  - The focus stayed on the control, including Next on the last page.
  - Back restored the fields on the event page, Compare, Member flow and "Through the event". I did not test Back on the alliance page or Merge.
  - A shared link to page 3 opened on page 3, with its section 80 px from the top.
  - The name typed in the alliance member list was kept.
- **Widths and themes.** I ran the interaction checks above only at 360 px in light mode. At 360, 640 and 1280 px, light and dark, I checked the first screens of `/`, the event, alliance and player pages. No page scrolled sideways, and every link was at least 44 px high. I opened 3 of the final screenshots: the event page at 360 px in dark and in Vietnamese, and the alliance page at 360 px in light. German, Vietnamese and Thai labels were measured on the event page.
- **Position.** On a finished KvK at 360 px, the links end 378 px down the event page, 484 px down the alliance page and 465 px down the player page. Each link I tapped landed 16 px below the header.
- **Without JavaScript**, on the event page: From/To, a quick range and a result link worked. I did not test the other forms without it.
- **The pending dot:** the code shows it, but I did not capture it on screen; the local server answers too fast.
- **Database reads** (Postgres statement log, real clock):

  | Request | Statements |
  | --- | --- |
  | Event page, repeated full load, with or without a range | 0 |
  | A range's first full load, with the event page already loaded | 3 |
  | Event page taps after the link prefetches were turned off: From/To, name search, Next | 1, 0, 0 |
  | First quick range after the cache was cleared | 27, over 3 server requests (78 and 11 before) |
  | Alliance page, warm full load | 15 |
  | Alliance page, first quick range, then From/To to a new range | 18, then 16 |

  On load, no range or page was prefetched. The results link on the alliance page ran 25 statements on a cold cache, over 2 server requests; I did not repeat it warm. The alliance page is not cached, as before, so each tap there reads it again, as a full load does.
- **A correction to my own measurements.** The #931 walkthrough ran the server's `Date` hours behind. Next uses the performance clock for a cache entry's age, so every entry looked expired. That made my first statement counts wrong, and it applied to #931's refresh times too. I repeated both on the real clock:
  - **Refresh times, real clock, on this branch's build:** a late sample from a real tick showed on an open page after **61 s**, and an early End after **57 s**, with no page load. After the sample, the filters, the open details and the scroll position were kept. After the End, the event page's range and search were kept; I did not measure scroll or open details then. #931's `LiveRefresh` and route are unchanged here, so its 60 s and 57 s stand.
  - **The poll route:** 5 statements on its first request, then 0, and 0 for an unknown event. Next keys a cached function by its built code, so a page and a route may keep separate copies. I did not test that, but the first request read the database although the page had just loaded the same data.
- **e2e:** the full suite passed: 108 passed, 11 skipped. The desk calendar test that failed once on #931 passed. It ran before the last documentation changes, which do not change the app.
- **Translations:** I compared the new strings with their meaning as labels and checked three languages on screen.
- **`pnpm vitest related` and `pnpm check`:** the results are in the report to the orchestrator.

## Open issues

- Not tested: Safari or an iPhone (the owner's device), WebKit, real Vercel latency, and a live page at the new position (the new links were only seen on a finished event, and in the e2e test on a running one).
- The event was a KvK with no Kill share section, so that link was not seen on screen.
- `dev` moved after #931's one merge. #938 changes documents only and takes D170, so this is D171. Expect a small conflict in `docs/decisions/README.md`.

## Next

- Product measure from the panel, not built: the share of phone visits to an event page that tap Kills by time and then choose a range. There is no event for it.
- The panel also suggested moving "Exact numbers" lower, trimming the alliance page's text links, and clearer names than "War turnout" and "Biggest changes". Not in this issue.
- If a fair before-and-after result is needed, repeat the first-glance test with the same event, a balanced order and the final design.
- The alliance page reads the database on every view. A shared entry would make its taps free.

What was missing from the task prompt? Whether `/`, which has no Kills by time section, should show it or link to it.

PR: (added by the orchestrator)
