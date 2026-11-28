# feat-931-live-event-pages — public event pages are readable while a KvK is running

Closes #931.

## Built

Until the End has a row, the public pages of an event use its latest stored readings. There are no upstream calls, no scheduled work, and no changes to the tick, collector, quota or reserve code.

### The audit: what each surface shows

States: **S1** only the Start; **S2** mid-KvK with a partial latest sample; **S3** after the last sample, before the End; **S4** the End run early from /admin.

| Surface | Before | After |
| --- | --- | --- |
| Live strip (`/`, event page) | S1 and S2 worked. The top three mixed readings with no times. S3: gone 2 minutes after the End was due. S4: correct, but an open page saw it only at the next slot (up to 15 min). | An older figure in the top three has its time. S3: stays and says the reading is due. A link to Kills by time. S4: within about a minute. |
| Pulse and standings | S2 worked, with each older reading's time. S3: moved under "During the event" and "At the last reading" 2 minutes after the End was due. S4 worked. Two windows: the standings counted the gap. | They carry the "So far" line and stay above the ledger until the End has a row. No gap counted. |
| Ledger | S1 to S3: the Start's figures with no change, and "Next update" named the End, not the next reading. S4 worked. | S2 and S3: latest figures and change since Start, with the time of an older one. An alliance with no reading keeps the Start's figures with the Start's time. Ranks stay the Start's and the page says so. "Next update" is the next reading. |
| Biggest changes | S1 to S3: "—" in every list. S4 worked. | S1: "No readings yet". S2 and S3: alliances and members, with the time of an older figure. No Rank tab until the End. |
| Alliance page: summary | S1 to S3: the Start only. S4 worked. | S2 and S3: the alliance's latest usable reading. The change is the one the event page's standings show. |
| Alliance page: Members | S1 to S3: the Start's list, no ± sorts, so the range worked only under Kills. S4 worked. Two windows: ± counted the gap. | S2 and S3: ± Might, ± Kills, Joined and Left against the latest reading. Level stays the Start's, with no change, because a sample has none. No gap counted, before or after the End. |
| Kills by time, server and alliance | S1: not shown. S2: worked to the newest sample, with no "So far". An alliance missing from it had no figures. The shortcuts said "→ End". A failed read counted as "Members: 0". S3 worked, with no "So far". S4: the End had its scheduled time, so "Last hour" went back from the wrong time. | S2 and S3: "So far", and shortcuts to the latest reading. The server list leaves out and lists the alliances the reading lacks, with no invented 0. One alliance uses its own latest reading, with its time. S4: the End has the time it ran. |
| War turnout so far (flag) | S2 and S3: worked with no times. Two windows: counted the gap. S4 worked. | Times on older rows, the "So far" line, no gap counted. |
| Fight clock | S1: "readings come in while this event runs". S2 and S3: the slots, with no "So far", and its link's `#live-during` target did not exist. S4 worked. It never refreshed. | S2 and S3: the "So far" line. The link's target exists, and the page refreshes. |
| Player, "Through the event" | S1: not offered (no sample). S2 and S3: the samples, then an End "no reading" that was not due yet. S4: the End had its scheduled time. Two windows: the first reading of window 2 counted the gap. It never refreshed. | S2 and S3: the "So far" line and no End row. S4: the End's own time. No change on the first reading of a new window. The page refreshes. |

Kill share vs might share still needs an End (D83). The KvK map is another PR.

### How a new reading reaches an open page

1. A run (a sample, or an End from the tick or /admin) finishes its row and invalidates the event cache and the `reads` tag (`lib/run.ts`, unchanged). Next applies this after the route has answered.
2. A visible tab asks `GET /api/events/[id]/latest` once a minute, and again when it is shown. The route answers from the shared cache, so asking again reads no database, and its answer is `no-store`. Pages were already `private, no-cache, no-store`, so the CDN keeps neither.
3. If the key differs from the one the page was rendered with, `router.refresh()` updates the page in place. The existing slot timers stay.

The Members list no longer remounts on a refresh. Its Might range used positions in the list of values, so new figures would have hidden members; `keepRange` keeps the values. A link to another filter still starts the list over. A new reading does not change a chosen range: `kills_to=end` keeps its value, and a time still ahead stays an option.

## Decisions

Recorded as dated amendments to D53, D69, D143 and D160.

- **Rankings that mix readings show the time; they do not leave the older alliance out.** The standings already worked this way. On the day's real event one sample missed 11 of 20 alliances, and leaving those out would hide half of the server. "Server kills by time" compares two named readings and never mixes, so it lists the alliances it leaves out.
- **`kills_to=end` is the live form.** The same address means the newest reading, then the End. "10:45 → 14:00" links to 14:00 while that is ahead. "Last hour" and "Last 2 hours" keep fixed times, so a shared link keeps its hour.
- **An event without an End keeps its figures so far.** The page stops polling at `SNAPSHOT_WINDOW_MIN` after the End is due.
- **A small poll instead of a page refresh every minute.** The alliance page reads the database on every view, so refreshing it every minute would add those reads for each open tab.
- **The link preview cards keep the stored figures.** They have no room for "So far".

## Deviations

- **The member list after the End changed for two-window events.** Its ± counted the gap. Without this change the figures would have jumped when the End replaced them.
- **Existing tests changed:**
  - `lib/windows.test.ts`: between windows the event is now live and waits for window 2's Before. Before, nothing was waited for.
  - `app/_ui/event-page.test.ts`: the first load makes 3 selects, not 1, because it also reads the stored windows. The second still makes none.
  - `live`, `fight-clock` and `kills-range-choice` tests pass the new arguments. Their expected values are unchanged.
- **The e2e event is a manual round.** A running scheduled event would take over `/` and the other specs' last event. The suite uses the real clock, so the test picks a seeded reading, not 12:00. The unit tests and the walkthrough cover the 12:00 and 10:45 shortcuts.

## Verified

- **`lib/queries/so-far.test.ts`** (PGlite, fixed times): the four states, a partial sample, a member missing from one side, two windows, an early End, live and final figures agreeing, and no private keys or map columns. Other tests cover the live shortcuts, the kept Might range, the poll route and a failed read's member count.
- **Browser walkthrough.** A production build, my own Postgres and ports, a local stand-in for the tracker and invented data. The server's clock was set to 2026-11-28, and the no-network preload logged no outside host. Playwright-core with system Chrome opened 10 pages in each of the 4 states, at 360, 640 and 1280 px, light and dark (240 screenshots). I opened 8 images (some of them crops). A script checked every page for its status, "So far" lines, sideways scrolling and console errors. It found no sideways scrolling. The only console errors were 404s; Vercel's analytics scripts and the sample badge and frame images I requested separately return 404 locally.
- **The walkthrough found two bugs, both fixed:** "Members: 0" for a failed read, and a "Next update" time that disagreed with the "So far" line.
- **Refresh.** One sample was stored by a real `POST /api/tick` 6 minutes after its slot, past the slot timers. An open event page showed it after 60 s. An End from a real `POST /api/snapshot?phase=after` at 13:37 showed after 57 s. Neither page loaded a new document. After the sample, the member search, sort, open details, scroll position and address were kept. After the End, the range's search and address were kept, and the same link showed "End · 13:37". I did not measure scroll or open details after the End. Locally, this does not include Vercel's tag propagation.
- **War-room question, answered by me from the screens.** "Who is fighting now?": the pulse shows kills per 15 minutes and opens each interval by alliance. "Who leads in kills since 12:00?": Server kills by time, then "KvK (12:00 → 13:15)", shows Ada of ELM with +743K. It also says OAK, RIV and WIL were not in that reading. No separate persona agents were run.
- **Translations:** the 12 new keys were translated into 17 languages with translate-copy. I sent 5 strings back (it 2, sv, id, fr), then stamped them.
- **e2e:** the new test passes on phone and wide. In the full run, 107 passed, 11 were skipped and 1 failed: the phone run of `desk-calendar.spec.ts`. The privacy guard could not read a desk calendar prefetch that a navigation cut off. The test passes alone (2 of 2), and this branch does not change the desk.
- **`pnpm vitest related` and `pnpm check`:** the results are in the report to the orchestrator.

## Open issues

- While the End's own run is in progress (up to about 100 s), a newly opened page shows no figures so far, because any End row ends the live view. This was already so. An open page changes only when the run finishes.
- When the End arrives, the pulse and standings move below the ledger. I did not check scroll anchoring in Safari.
- A running End that was abandoned still counts as the End, as before.

## Next

Follow-ups, not built:

- `/` takes an event as the home event only when one of its readings is `complete`. A KvK whose Start is `partial` does not become the home page (D28).
- "Through the event" reads only the alliances a player was in at the Start or End. A player who switches mid-event shows "no reading" until the End is stored, and one who joined mid-event is not listed until then.
- The fight clock's sentence says "of the event's total" while the event runs. The "So far" line above it gives the time.
- #929 moves the alliance totals to the members basis.
- #939 (results nearer the top, filters without a reload) is built on top of this branch.

What was missing from the task prompt? That an early End was shown at its scheduled time, and that the live figures disappeared 2 minutes after a late End was due; the issue's known gaps named neither.

PR: (added by the orchestrator)
