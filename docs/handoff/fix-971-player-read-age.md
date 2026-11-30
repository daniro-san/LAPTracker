# fix/971-player-read-age — player reads are dated by their data, not by our read (issue 971)

## Built
- `lib/player-read-time.ts`: the one helper for "the time of this player read's data". `copyTimeOf(readAt, ageSeconds)` returns the copy's time (`read_at` less the answer's `age_seconds`), or null when the answer states no usable age. `newestDataFirst(column)` is the SQL order "newest data first, unknown last".
- The adapter reads `age_seconds` (`PlayerFacts.ageSeconds`). `player_reads.data_at` is new and holds the copy's time, written by `storePlayerRead`. Migration `0098_player_read_data_time` adds the column and fills it for stored reads whose kept answer states an age.
- Every place that uses a player read's figures or places was checked (table below). Six were fixed.

| Place | Time it used | Verdict |
|---|---|---|
| Recruit check trail (`playerTrail`): might, kills, alliance, moves, "as of" | `read_at` as the data's time | **Fixed**: `data_at`; a read with an unknown time is left out |
| Shield readings of a check's window (`shieldReadings`): Raid prep rows and counts, member card shield, status line, Discord post, pushes, tick marks | newest by `read_at` | **Fixed**: the newest `map_updated_at` decides; `read_at` only places a read in its window |
| Insights' weekly shield counts (`shieldPassCounts`) | newest by `read_at` | **Fixed**: same order as `shieldReadings` |
| Raid prep / card checkpoints ("map Fri 22:33 ST") | `map_updated_at`, else `read_at` shown as the map's time | **Fixed**: no map time gives "map time unknown" and no age |
| Game language (member card, follow-up, notice counts) | newest by `read_at` | **Fixed**: newest `data_at`. The card's "(read {date})" is the read's date and says "read": kept |
| Usual hours (`lastSeenTimes`, Insights and member card) | `last_seen_at`, windowed by `read_at` only | **Fixed**: the `last_seen_at` itself must be in the window |
| Squads (`storeSquads`): newest row per squad | newest by `read_at` | **Fixed**: a sighting older than the newest stored `seen_at` adds no row |
| Status line "Raid Shield check {at}", Discord "read {time}", Raid prep count time | `read_at`, labelled as the check's time | Correct: the check's own time is meant |
| Tick marks (`tickMark`: mark time ≥ morning `read_at`) | `read_at` | Correct: it asks whether the mark was written from that read |
| KvK desk map shields (`shieldScans`) | `map_updated_at`; `read_at` bounds the window | Correct |
| Fighting in the mud (`kvk-mud.ts`, #1017/#1020) | history rows bucketed by `observed_at`; reads from the war's start to 7 days after the event's end (`mudPlacesAt`: from the slot's start) | Correct: a read made before a slot cannot hold rows observed in it, and 7 days covers a day-old copy |
| History rows (`player_history`: Insights origins, member origin, `trailNames`) | `observed_at` | Correct |
| New members queue (`alliance.updated_at` > the day's roster read) | the tracker's own time | Correct |
| `scripts/kills-proof.sql` | none (whether kills were ever known) | Correct |
| Public player pages (`lib/queries/player*`), `lib/lookup.ts` | do not read `player_reads` (lookup is the alliance read) | Not affected |
| Squads' `seen_at ?? read_at` (main squad might rule, "+1.2M since …", "last …") | `read_at` when `seen_at` is missing | Left as is: D117 decides this; see Open issues |

## Decisions
- The data time of a read's top-level facts (might, kills, VIP, alliance, server, language) is the copy's time from `age_seconds`. Basis: in handoff 08zzzo the alliance endpoint's `age_seconds` (3135 s) matched its `updated_at` (52.3 min); the player body has no `updated_at` of its own. This is an assumption, written in D132's amendment.
- A read with an unknown data time loses to every read with a known one ("unknown last"). In the trail it is left out, because it cannot be placed in time.
- Amendments dated 2026-11-30 in D132, D137 and D117. "Docs stay true": the comment in `lib/sources/v1.ts` that said a player copy is "up to 60 minutes old" was corrected.

## Deviations
- An existing Raid prep test (`Accept the tracker's …`) had a later reading with no map time. Under the new rule it no longer beats a reading with one, so that reading now has a map time. The test's intent is unchanged.

## Verified
- `pnpm vitest related --run` on the changed files: 512 files, 3447 tests passed (the schema change pulls in the whole suite), on 87413316's tree before the handoff.
- Ten deliberate breaks, one per rule, each caught by its test, every file restored and its hash checked: copy time stored, trail by data time, language by newest data, last-seen window, shield newest map, pass counts newest map, checkpoint with no map time, older squad sighting, nulls last, `age_seconds` parsed.
- New tests (invented data): an old-data read used after a newer one (language, shield readings, pass counts, squads); a read at 00:10 ST whose copy is from 23:30 ST the day before; an unknown data time (trail, checkpoint, language).
- `pnpm check` once on the final commit (see the report).

## Open issues
- D117's rule "no `seen_at`: our first read of that observation is the sighting" uses `read_at` as a squad's time. It decides when the tracker's main squad might replaces an officer's value, and it is shown as "since {date}" and "last {date}". D117 measured `seen_at` as always present, so it is not changed here. The owner decides whether to use `data_at` there, or to treat the time as unknown.
- `age_seconds` as the copy's age is not checked against stored player reads here (no production data). One read-only SQL query can check it: compare `data_at` with the newest history row's `observed_at` per read.
- Fighting in the mud reads x and y from `raw_json`, which is cleared after 90 days, so events older than that show no mud data. This is existing behaviour.

## Next
- Owner: decide the `seen_at` fallback above.
- Run the read-only `data_at` check against stored reads, and share the totals only.

What was missing from the task prompt? The player body has no `observed_at` or `source_updated_at` of its own, so the prompt did not say which time stands for the copy; this PR uses `age_seconds`.

PR: (added by the orchestrator)
