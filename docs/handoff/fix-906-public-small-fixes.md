# fix — public small fixes (issue 906)

## Built

None of the issue's three points was on `dev` (checked against `origin/dev` at 42f77f2a; #939 and the perf work did not touch them).

- **Compare way back.** `compare.stop` is "Back to the ledger" (was "Stop comparing"), with a `←` instead of `✕` (`app/_ui/ComparePicker.tsx`). Where it leads is unchanged: the player page, the alliance page or the event.
- **Compare table on phones (D158 rule 6).** `CompareCard` (`app/_ui/EventCompare.tsx`) draws, below 640 px, a `<table>` with one column per event plus the difference column ("28 Nov vs 21 Nov", set off by a hairline), and one row per figure (Might, Kills, Members). The column head carries the date and rank, and for a player the alliance under them. From 640 px the grid rows are unchanged. The alliance, member and player compare cards all go through it. `compare.lead` now describes both layouts ("The figures under "vs" are…").
- **/players starting list.** With an empty search, `app/_ui/PlayerStartList.tsx` shows the home event's member lists from Biggest changes (Might ▲, Might ▼, Kills ▲), headed "Biggest changes in the latest event" and linked to that event. Each row links to the player. It reuses `Movers` (new optional `title`) and `memberScope`. The data is the home page's own shared entry (`loadEventPage(null)`, D143). Nothing shows before the event's End is in, or while the End leaves an alliance out (`coverageText`).
- **Day by day compact rows.** From 640 px each line of `PlayerDays` is one row: when and what, then Might and Kills with the change beside each, under one Might/Kills head row (`aria-hidden`; each row keeps its labels as `sr-only`). Notes (windows, moved, renamed, gap, first) span the row. Below 640 px it is unchanged.
- `Movers`: the list panel uses two columns from 640 px only when it shows two lists. A members-only tab (the alliance page, /players) now takes the whole width.
- Copy: `compare.stop`, `compare.lead` and the new `search.movers` in all 17 languages (translate-copy flow), stamped.
- Tests: `app/_ui/public-small-fixes.test.ts`, one test per behaviour (4).

## Decisions

- **Reads.** /players with an empty search reads `loadEventPage(null)`: the same shared cache entries as `/` (event list, `event-page`, the D173 gains). With a warm cache that is no database read. On a cold entry it is the same shared read the home page would do. With a search, the page reads what it read before.
- **Starting list only after the End.** Before the End the lists are "so far" figures, and the home page shows them with reading times (`older`) and the Basis line, which need the so-far read. To avoid a new read, /players shows nothing then. While a new event runs (it becomes the home event), the starting list is hidden until its End.
- **Hidden, not annotated, when coverage is short.** Naming the missing alliances needs the event rows' tags, which are worked out per view on the event page. Hiding the list costs nothing and never shows an incomplete "biggest" list as complete.
- **"Back to the ledger"** is the issue's wording and the 404/500 button's. The link still returns to the page the comparison came from (player, alliance or event), which is part of the ledger.

## Deviations

- `Movers`' two-column rule also changes the alliance page's Biggest changes at 640 px and wider: its one members list now takes the whole width instead of the left half. Same component, same fix; the review found the empty half on /players.

## Verified

- `pnpm vitest related --run <changed files>`: exit 0; 266 test files, 1,991 tests passed.
- `pnpm check`: exit 0; Vitest 557 files passed (5 skipped), 3,802 tests passed (27 skipped); drift and i18n up to date.
- `e2e/public.spec.ts` (360 and 1280 px, production build, local Postgres with the e2e seed): exit 0, 28 passed.
- Shots: `/Users/danilordasilva/orca/workspaces/LAPTracker/wt/_shots/906/` (360 and 1280 px, light and dark; invented e2e seed). Each test was proved by one deliberate break, and every file was restored to its hash.

Persona review (a new visitor on a phone, plus an adversarial reviewer, one subagent): APPROVED with no must-fix items. Its three should-fix items were fixed here: the compare lead for both layouts, the half-empty Movers panel, and the starting list during short coverage.

## Open issues

- Nice to have (review): at 360 px the column just before the difference column's hairline has no right padding, so its figures touch the line.
- Nice to have (review): on /players at 360 px, the Movers tabs are icons only, and the heading's magnifier sits right under the search box. Both come from the shared Movers card.
- A player's compare column head reads the alliance name in every column. That is correct, but long for a screen reader.

## Next

- Follow-ups: the two nice-to-have items above, if the owner wants them.

What was missing from the task prompt? Which "big movers" the starting list means (the home event's member lists were used) and what it shows while an event runs.

PR: (added by the orchestrator)
