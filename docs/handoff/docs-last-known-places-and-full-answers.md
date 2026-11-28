# Last known places on the KvK maps (D163 amendment 2026-11-28f) and full upstream answers (D170)

## Built

- D163 amendment 2026-11-28f, with the matching wording in `CLAUDE.md` and `.claude/rules/private.md`.
- D170, its row in the decisions index, and a storage note in each decision it amends. No code changes.

## Decisions

- **Owner:** build the maps even though places can repeat, and make that clear on screen so people aren't confused or wrongly blamed. The owner asked whether `fresh` could get newer places. They proposed ("talvez") storing all the upstream data we receive and filtering it in our endpoints. They then said this applies to existing probes and to testing other `/api` endpoints through the tracker's site.
- **Orchestrator, D163:** the wording and note; the time and change rules; removing everything based on castle distance, including the debrief's Map section; the default castle point and grid (from the site's script, not checked in the game); the shield rules; and adding no read in this amendment. Only the evidence about old or repeated places comes from issue 928's counts.
- **Orchestrator, D170:** treating the storage proposal as a decision; which answers and fields count; where they are stored; how they are read, exported, deleted and logged; the scheduled-probe exceptions; no new calls or backfill; the size and retention rules; and the source limits. Not testing `/api` is the orchestrator's departure from the owner's request, because of `robots.txt` and the closed refresh. The owner did not choose that limit.
- D170 point 1 follows "todos os dados", so it has no exception for `alliance_members` or opponent answers. The build reports their size before release.

## Deviations

- The owner also asked to test the tracker site's `/api` endpoints. They were not called, for two reasons: the site's `robots.txt` disallows `/api/`, and opening an alliance page can start the refresh that the maintainer closed. Only the home page, the map page and their scripts were read.

## Verified

- Docs only. Prettier was run on the changed files. CI runs the full check.
- Endpoints named in those scripts, none of them called: `/api/alliances/`, `/api/players/` (and `/api/players/{uid}/arena`), `/api/game-status`, `/api/leaderboard`, `/api/leaderboard/faces`, `/api/search`, `/api/stats`, `/api/servers`, `/api/map?kid=`, `/api/map/update?kid=` (POST) and `/api/map/update/status?kid=`. Other pages' scripts were not read, so this list may be incomplete.
- The map page's script loads the map per server (`kid`) and reads a last-updated time for it (`stats.last_updated_at`). Its "Update Map" button has a cooldown. The script does not show whether `/v1` answers use the same scan.

## Open issues

- Not known: whether `/v1` places are newer after a person presses "Update Map" on the site. This can be checked without extra calls by comparing the time of the press with `map_updated_at` in the next scheduled player reads.

## Next

- Build the desk map (PR 936) and then the public map under 2026-11-28f. Store full answers under D170.

What was missing from the task prompt? Nothing.

PR: (added by the orchestrator)
