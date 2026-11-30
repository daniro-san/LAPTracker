# feat/member-kills-by-time

## Built
- Kills by time (officers' ask on Discord, 2026-11-28): members ranked by kills gained between two of an event's readings (Start, any 15-minute sample, End). No upstream call: it reads stored rows only.
- `lib/queries/kills-range.ts`:
  - `rangeReads(db, eventId, unionId?)`: the public event's Start, samples and End in time order (running reads and rows between windows left out). Each reading says whether that alliance (or, without one, any alliance) has a fresh row that was read. Keys: `start`, `end`, or the slot as `2026-11-28T12:00Z`.
  - `pickRange(reads, search)`: zod at the boundary. `kills_from` and `kills_to` must name two known readings, earlier then later. Anything else falls back to the first and the last reading (Start to End, or Start to the newest reading while the event runs).
  - `killsRange(db, eventId, from, to, unionId?)`: reads the two readings' rows of one alliance, or of every alliance the event read. Start and End members come from `member_snapshots` (uid, name, kills). A sample's members come from `member_uids`, `member_names` and `member_kills`. It never selects `member_x`, `member_y`, `raw_json` or `avatar_url`.
  - An alliance with no usable row at either reading goes in `unread` and is left out of the totals. Members are matched by uid across the counted alliances, and a member who switched alliances counts in the later reading's alliance (as in D53). A member missing from one reading, or with a null kills figure there, goes in `unpaired`. Places are competition ranks (`rankBy`).
  - `nearestUsable` finds the nearest reading an alliance has. `rangePage` gives 50 rows per page after a name search and keeps the whole list's places.
- `lib/queries/kills-range-params.ts`: the two URL names, in a module that imports nothing, so the client picker can read them.
- Cached reads in `app/_ui/public-reads.ts`: `sharedRangeReads` and `sharedKillsRange`, in the `reads` public cache (D143). A sample run invalidates them. Only validated reading keys become cache keys, so a made-up URL adds no entry.
- Event page `/events/[id]` (owner addition): a "Server kills by time" section under Movers (`ServerKillsByTime` in `app/_ui/KillsByTime.tsx`, passed to `EventView` through a new `belowMovers` slot). It shows the picker, then Kills gained, Members counted and Alliances counted. Below that: a name search (GET form, `kills_q`), 50 rows a page (`kills_page`, Previous and Next links), and rows that read place · name · [tag] · +kills. The tag links to that alliance's event page with the same range and `sort=killsDelta#members`. Then come "n not counted: they left or joined between the two readings" (a `<details>` that opens the names with their tags) and "Alliances not read at that time", with the line "Their members are not in the totals or the ranking." and each tag linked with its member count. Tags and names are 44 px tall tap targets. The card is capped at `max-w-2xl`. `/` (the home event) does not show this section, because the owner asked for the event page.
- Picker (both views, `app/_ui/RangeForm.tsx`; its contents in `app/_ui/kills-range-choice.ts`): quick-range chips sit above the two selects. All but the KvK's 10:45 to 14:00 end at the last reading.
  - On a KvK event: "KvK (12:00 → End)", from the first sample at or after the event's own time (`event_at`). Then "10:45 → 14:00" (owner, 2026-11-28). Then "Pre-KvK (from Start)", the whole event (owner, 2026-11-28: leaders fight before the KvK opens, so the Start stays earlier and both views stay available). Then "Last hour" and "Last 2 hours".
  - "10:45 → 14:00": the two times are `KVK_WINDOW` in `app/_ui/kills-range-choice.ts`, resolved with `serverInstant` (through `SERVER_TZ`) on the event's own server day. The chip runs from the first to the last usable reading inside that window, so a missing edge slot gives the nearest reading inside. Its label is the two readings' times in the page's clock (the viewer's own time when they chose it), so it needs no copy key. With fewer than two usable readings in the window, the chip is hidden. On the alliance page, "usable" means that alliance was read, so its chip can differ from the event page's.
  - On any other event: "Last hour", "Last 2 hours", "Whole event".
  - A KvK event is a scheduled (not manual) event on a KvK day (`isKvkDay`, #806), read from the shared event list. A chip the event is too short for is left out. The selects stay for any other range.
- Under the totals there are muted lines: why some members are not counted, and, for a range other than Start to End, "Kills gained count every fight in the chosen range, attacking or defending, including after the event's own time." The owner confirmed from battle reports that defending troops gain kills. `lib/copy-war.ts` says the same since #927, merged into this branch from dev.
- Alliance event page (UX panel): no second table. The picker sits in the Members list directly under the sort chips while the sort is Kills or ± Kills. The form keeps `sort` and lands on `#members`. For a range other than Start to End with no figures (a reading missing or a gap row), the list shows no cards: only the picker's note and its nearest-reading link. Start-to-End cards never show under another range's label.
  - With Start to End chosen, the list is unchanged.
  - With any other range, compact rows replace the 165 px cards (`app/_ui/RangeMembers.tsx`): place · name · kills gained · "Total at ‹To time›". Ties are sorted by name. Above them: Kills gained and Members counted. Below them, "Not in both reads", with names and no numbers. The name search filters these rows too. The place comes from the active sort: the range's competition place for ± Kills high first, else the row's position.
  - If the alliance has no reading at a chosen slot, a line says so, with a link to the nearest reading it has on that side of the range.
- Copy: `killsRange.*` in `lib/copy.ts` (EN). Translated into all 17 languages with the translate-copy flow (Haiku translators), then stamped.
- Tests: `lib/queries/kills-range.test.ts`. The cross-alliance ranking and range sum; one alliance's range; a member missing from one reading is not ranked; an alliance missing at a slot is left out and listed, and the slot reads as not usable, with its nearest reading; no private field in the result or the source; invalid params fall back to Start to End; pagination with a search. `app/_ui/kills-range-choice.test.ts`: the KvK's 10:45 to 14:00 chip with the exact slots, and with a missing edge slot (plus hidden with one reading).

## Decisions
- Multi-window events (D160): a range across windows is allowed and summed the way D160 sums an event. It reads the Befores and Afters between the windows it spans (for one alliance, at most 2 + 6 rows) and subtracts what changed between them. This way the default Start to End matches Movers' kills on a two-window event; a test asserts it against `memberMovers`. A line says the range covers n windows. If a row between windows is missing for the alliance, the alliance is unread. On the alliance page this shows the "gap" line.
- The pairing of the rows between windows lives in one place: `betweenPairs` in `lib/queries/events.ts`, which `betweenWindowIds` (Movers' `eventBetweenIds`) and Kills by time both call. Kills by time reads those rows with no status filter, as Movers does, so Movers' rule wins. A row still running holds only the alliances it has already read, and an alliance it lacks is unread.
- A chosen range, search or page (`kills_from`, `kills_to`, `kills_q`, `kills_page`) is `noindex` on both the event page and the alliance page, through one check (`killsRangeIn`).
- The event page's section and the alliance list's compact rows share one `Figures` row (`app/_ui/RangeForm.tsx`).
- "Usable" means fresh and read with no error, the same rule Movers uses. A stale sample row counts as "no reading".
- Reading options are labelled in the page's clock (server time by default, as the page already does). Start and End are labelled `Start · 12:00` and `End · 14:05` from the event's `before_at` and `after_at`. A reading where the alliance has no usable row is labelled `12:15 · not read`.
- On the alliance page the range applies only while the sort is Kills or ± Kills (UX panel). During a live event there is no End roster, so ± Kills is not offered (existing rule). The range then works under the Kills sort only.
- The URL params are `kills_from` and `kills_to`, because `from` is already used by the member list's arrival line (`?from=war_turnout`).
- The server list's search and pages are GET params rendered on the server, not client state. The page sends 50 rows, not up to about 2,000.

## Deviations
- The task first asked for a separate per-alliance list. The UX panel's input replaced it with the Members list extension above, so the alliance page has no "Kills by time" card.
- The section anchors I link to (`#members`, `#kills-by-time`) already had `scroll-mt-20`; nothing else was changed for the sticky header.

## Verified
- `pnpm vitest related --run` on the changed files: 212 files, 1260 tests passed.
- `pnpm check`: passed (prettier, eslint, tsc, the full vitest run, drift, i18n). `lib/queries/kills-range.test.ts`: 8 tests passed, including the two-window cases: Start to End equals `memberMovers`, and an alliance with no row between the windows is in `unread`.
- Dev merged twice: #927 (id, nl and zh-CN glossaries conflicted) and #926 (tr and vi). Each of the five is dev's file plus only this branch's rows. All 17 glossaries were compared with dev at 2f17616a row by row, whitespace normalised: no row lost, dev's rows in the same order, and only kills-by-time rows added. es, fr, ko, pt-BR and uk keep those rows under a "Kills by time (#917)" heading with its own table header; that header is the only repeated row.
- Translations spot-checked. The es and tr versions of "Not in both reads" meant "in neither", so I corrected them by hand.
- Not run: a browser check at 360 px. No local Postgres server is available here for `pnpm dev` with the seed.

## Open issues
- If the alliance page is opened with `show=joined` or `show=left`, submitting the picker drops that filter (the form keeps only `sort`).
- A member seen only in samples (joined after the Start and left before the End) appears in the range rows, but not in the regular Members list.

## Next
- Browser check at 360, 640 and 1280 px, light and dark: the event page section and the alliance list's compact rows.
- Optional: keep `show=` across a picker submit.

What was missing from the task prompt? That the URL name `from` was already taken by the member list's arrival line, and that the alliance page already had a full per-member kills list (`?sort=killsDelta#members`) that the range could extend.

**Note 2026-11-30 (feat/941-side-and-kvk-preset):** the KvK quick range is now 12:00 → 16:00 ST, from `event_at_utc` and `KVK_EVENT_MIN` (D69 amendment 2026-11-30); `KVK_WINDOW` is gone.

PR: (added by the orchestrator)
