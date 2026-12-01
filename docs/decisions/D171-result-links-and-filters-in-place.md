## D171 — Links to an event's results near the top of its pages, and public filters that change the page in place (2026-11-28, owner, issue 939; amends D57, D68)

Why: on 2026-11-28 the owner tried v5.72.0 on an iPhone. The results were too far down the page, and every filter reloaded all of it. At 360 px, on invented data, "Server kills by time" started 1,987 px down the event page, and nothing on the first screen linked to it.

**The links** (`ResultLinks`, `EventResults`, `AllianceResults`).

- Event page and `/`: a title and one button per section the page has, under the date (and under the live strip while the event runs): Kills by time, Biggest changes, War turnout, Kill share, Server pulse. They are two to a row below 640 px, at least 44 px high, and a long label takes two lines. They replace the two jump links of the status strip and #931's link in the live strip.
- Title: "KvK results" on a KvK (`isKvkDay`) and "Event results" on any other event. While there is no End it is "KvK so far" or "Event so far", because "results" sounds final.
- `/` has no Kills by time section, so its link opens the event's own page (›). A range chosen on `/` would be lost when the home event changes.
- Alliance page: Kills by time, which is its member list sorted by kills, and Biggest changes. Members is linked only when there is no Kills by time, because both open the same list.
- Player page: one plain link to "Through the event", with no title.

**Two designs were compared** on first screens of a local production build (360 x 780): A, one "KvK results" button; B, a row of section links. Three fresh agents, an officer who reads English as a second language, a mobile UX designer and a product strategist, answered "Where do I see who got the most kills between 12:00 and 14:00?" for each screen before they opened the next one.

| Screen | What they would tap           | How sure (1 to 5)                                                                |
| ------ | ----------------------------- | -------------------------------------------------------------------------------- |
| Before | "During the event", or scroll | 2, 2, 2                                                                          |
| A      | "KvK results"                 | 2 (officer), 3 (designer), 2 (strategist) that it answers the question           |
| B      | "Kills by time"               | 4 (officer), 5 (designer), 5 (strategist) for the tap; 3, 4 and 4 for the answer |

All three would ship B. Limits of the test, named by the agents:

- The "before" screen was from another run. It ended at 13:37 and showed "1 failed", so it was not a fair baseline.
- The order of the screens was not balanced.
- The question is close to B's label.

The choice also rests on the measured position above. B costs about 70 px more than A, so the second alliance card is mostly below the first screen. "KvK summary" (the owner's example) was rejected: the links lead to details. After the test, "During the event" became "Server pulse", because it competed with Kills by time; the title became darker; long labels may wrap; the "so far" titles, the shorter alliance row and the plain player link were added. The final version was not shown to the agents again.

**Filters in place** (`QueryForm`, `InPlaceLink` in `app/_ui/InPlace.tsx`).

- A form stays a native GET form and a link a real link, so both work without JavaScript, and the addresses, parameters and anchors stay the same. With JavaScript the router changes the address with `scroll: false`, and the control shows a pending dot (and `aria-busy` on a form). Back and shared links work.
- `next/form` is not used. It has no pending state for a GET form. Next keeps a page's state when only its query changes, so a select with a `defaultValue` would keep its old choice after Back or a swap. `QueryForm` sets its fields from the address when the address changes and when a submit's answer arrives. New figures for the same address (#931) leave the reader's unsent choices alone.
- Nothing is prefetched: not the ranges, pages or swaps, and not the player and alliance links in the Kills by time lists, because every new range drew new rows whose prefetches cost more reads than the range. Statements per tap on the event page, with and then without those prefetches: From/To 13 and 1, name search 57 and 0, Next page 186 and 0.
- The last page's Next and the first page's Previous stay links with `aria-disabled`, so they keep the focus.
- Used by Kills by time (quick ranges, From/To, the nearest-reading link, name search, pages), the alliance member list's range and its "×", "Through the event", Compare, Merge and Member flow. `PlayerSearch` already worked this way.

**Amendment 2026-11-28 (UX review, issue 939).**

- **Back.** A plain `#` link's history entry has no page that Next can restore. After Back, the address changed and the figures did not. `JumpLink` uses Next's `Link`, as its docs say, and moves the focus to the section, as a plain link does. It is used for the result links and for the other `#` links in the body of the event, alliance and player pages. The header's skip link stays a plain link.
- **Late answers.** When a form's answer arrives, only the fields that are still as they were sent take its values (`fieldsToSet`), whichever answer comes last. Back, quick ranges and swaps set every field. The search results and "Through the event" name the choice they used, because the field can already hold a newer one. The other filters' results already did.
- **Offline.** When the browser says that it is offline, a filter change keeps the page and offers "Try again". There is no request before a change: it would add a round trip to every one. A connection that the browser still reports can fail, and Chromium then shows its error page. This is the same limit as for live pages. To be looked at again when Next has a stable option.
- **Screen readers.** A new range, search, page or player event is said once, in its short text, or "No member matches this name." (`Announce`). A page that updates itself says nothing.
- **Biggest changes** opens on the first tab that has rows.
- **The first card.** On a finished KvK the first alliance card starts at 561 px, not at 480 px or less (DESIGN.md, UX review S1). The UX review's panel accepts this. The links answer the owner's complaint that the results were too far down: "Server kills by time" started 1,987 px down, and nothing on the first screen linked to it. The first card stays on the first phone screen.

**Amendment 2026-12-01 (port onto dev after #931, issue 939).**

- `/` now has the server-wide Kills by time as well (`/` and `/events/[id]` are one assembly, `app/_ui/event-route.tsx`). Its result link points to the section on the same page (↓), like every other result link on the event page. The rule above that `/` opens the event's own page (›) no longer applies. No result link opens another page now, so none ends in ›.
- `InPlaceLink` keeps `data-view-control`, so a quick range still counts as `public_view_changed` (issue 1064).
- Statements per view, on the e2e seed with `log_statement=all`, dev at `f6300c84` against this branch: a warm full load of `/` 115 and 115, a warm alliance page 37 and 37, a name search 45 and 1. The result links read only the shared cache entries that Kills by time already reads (`sharedRangeReads`, `sharedEvents`).
- The UX review of 2026-12-01 (a new visitor on a phone, a war lead, an adversarial designer; 360 and 1280 px, light and dark) approved with no must-fix item. The new visitor would tap "Kills by time" to see who got the most kills between 12:00 and 14:00 (sure: 4 of 5).
