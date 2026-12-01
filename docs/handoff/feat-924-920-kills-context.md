# feat/924-920-kills-context (2026-12-01)

Issues #924 and #920, the public parts. The desk debrief parts shipped in #1019. The From/To presets
"KvK (12:00 → End)" and "Pre-KvK (from Start)" shipped with #917.

## Built

- **Might beside kills (#920), from lib/kills.ts.** `killsBetween` now gives each member a `might`: To's might
  minus From's, from the same two readings as the kills gain. It is null when either reading lacks the might or
  lists the member twice, and never 0 in place of an unknown. `readMembers` (lib/queries/kills-rows.ts) reads
  `member_power` for samples and `member_snapshots.power` for a Start or End, in the same select as kills. The
  shared-cache copy (`packKills`) keeps it.
- **Where it shows:** a second line, "Might −5.2M", under the kills gain in:
  - the event page's Server kills by time rows;
  - the alliance page's range rows (`RangeMembers`);
  - the Kills rows of Biggest changes (Movers), on the event and alliance pages.

  Neutral words, no colour or arrow (`MightChange` in app/_ui/Num.tsx). Nothing shows when the might is unknown.
- **KvK split (#924):** under each alliance's kills gain on a KvK, one line, "+95K from 12:00, when the KvK
  opened", then "Tracker data: 12:01 to 15:17" on its own line. The figure is lib/kills.ts's gain from the
  sample at the KvK's own time (`event_at`) to the same End (`loadKvkGains`, app/_ui/kills-context.ts, through the
  D143 cache). An alliance with no reading at that time gets "No reading at 12:00, when the KvK opened: total
  only".
- **Turnout (#924):** under the same gain, "47 of 99 members gained kills": gainers of the members counted
  (`KillsAlliance.gainers`, `counted`). The words reuse `copy.merge.turnout`.
- **Pages:**
  - the event ledger: below 640 px, stacked under the Kills gain in the card; from 640 px, one sub-line under the
    row, from the Might column to the Members column ("+572K from 12:00, when the KvK opened · 11 of 11 members
    gained kills · Tracker data: 12:00 to 14:00"), which breaks only between its parts;
  - the event's alliance page: a full-width line under the summary band, stacked below 640 px and one line from
    640 px;
  - Event vs event (each event's KvK line under the alliance card, KvK split only).
- **Copy:** lib/copy-kills-context.ts (`killsContext`), translated into the 17 public languages and stamped. Three
  glossary rows were added by the translators (de, uk, zh-CN).

## Decisions

- **The split is a line, not a bar.** The issue body asks for one line ("127K kills · 95K from 12:00"). The two
  ranges are not additive under D173 (each counts members in both of its own rosters), so a Prep · KvK · After
  bar would not add up to the total. The line gives the KvK figure with its own tracker times.
- **No top-5 share on these pages.** The task's rule is "no percent of kills". War turnout on the event page
  (flag `war-turnout`) keeps its own top-5 share, unchanged.
- **No line** before the KvK opens, on an event that is not a KvK (`kvkOf`), while `kills-gained-paused` is on,
  or while the alliance's whole-event gain is unknown. If the gain from 12:00 is unknown for another reason (the
  End has no newer data), there is no line either, never a 0.
- **Might at every width**, not only from 640 px: these rows look the same at every width, and the line fits at
  360 px (screenshots).
- **The player's event timeline** ("Through the event") already shows Might and Kills side by side, each with its
  change. No change there.

## Deviations

- Player pages get no KvK split line. The task named the event, alliance and compare pages.
- Event vs event shows no turnout: its figures do not carry the `KillsResult`.

## Verified

- `pnpm vitest related --run <changed files>`: 325 files, 2,549 tests passed.
- `pnpm check` (heavy.sh): exit 0. 537 files, 3,693 tests passed; drift clean; i18n has 17 languages up to date.
- `e2e/public.spec.ts` (heavy.sh, own Postgres cluster and ports): 24 passed at 360 and 1280 px, exit 0.
- New tests (invented data): the might change in lib/kills.ts (known, unknown, listed twice, 0); the pack keeps
  might; might from stored readings on Kills by time and on the Movers Kills rows (PGlite); the KvK line with
  tracker times and turnout; the no-reading line; no line for an unknown gain; `loadKvkGains` reads nothing
  while paused, on another event or before 12:00, and reads 12:00 → End after; the might line's text.
- Deliberate breaks, each caught by a test, then restored:
  1. unknown might as 0;
  2. the pack dropping might;
  3. the Start/End power not read;
  4. the sample power not read;
  5. Movers dropping might;
  6. the pause check removed;
  7. no-reading returning nothing;
  8. the unknown-gain check removed.

  The pause test first passed with the break (its case also had no reading after 12:00), so it was fixed to
  isolate the pause.
- Layout follow-up (coordinator, 2026-12-01): the wide sub-line above. Then `pnpm vitest related` (50 files,
  384 tests passed) and `e2e/public.spec.ts` (heavy.sh, 24 passed at 360 and 1280 px, exit 0) again.
- Screenshots at 360 and 1280 px of the seeded e2e data: ledger, Kills by time, the alliance page's Movers Kills
  rows ("Might −13.0M" on a hit member), the alliance summary, and Event vs event (one KvK with the 12:00
  sample, one without).

## Open issues

- The e2e seed gives every member the same kills gain, so the event page's Members Kills list is empty (D173's tie
  rule, `topOf`). The Movers might line is shown on the alliance page's list instead.

## Next

- #924: a KvK split line on the player page's event figures, if wanted.
- #920 and #924 can close once this ships, unless the owner wants the player-page line.

What was missing from the task prompt? Whether "no percent of kills" also rules out the top-5 share that #924's
comments ask for. I read it as yes.

PR: (added by the orchestrator)
