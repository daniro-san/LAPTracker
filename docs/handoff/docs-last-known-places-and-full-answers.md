# Last known places on the KvK maps (D163 amendment 2026-11-28f) and full upstream answers (D170)

## Built

- D163 amendment 2026-11-28f, with the matching wording in `CLAUDE.md` and `.claude/rules/private.md`.
- D170, its row in the decisions index, and an amendment to D69. No code changes.

## Decisions

- The owner decided both on 2026-11-28, in chat. The quotes are in the decisions.
- The note on the maps, what the maps must not claim, and the removal of everything based on distance from the castle (the KvK debrief's Map section included), the castle's default point, and when a shield shows are the orchestrator's way of applying "deixar isso explícito na tela". They follow from the counts on issue 928.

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
