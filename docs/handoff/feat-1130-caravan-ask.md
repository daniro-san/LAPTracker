# feat: members ask for a caravan role, officers see who asked (issue 1130, D179)

Closes #1130. New decision D179 (amends D178 with a dated note). Migration `0107_caravan_asks` (dev's latest was `0106_map_plan_start`).

## Built

- **Storage.** `caravan_asks(workspace_id, uid, role, asked_at)` in `lib/schema-calendar.ts`, primary key (workspace, uid), `role` checked to `coach`, `vip`, `either`, cascades from the workspace. `lib/repo/caravan-asks.ts`: `asksOf`, `askOf`, `addAsk` (asking again keeps the first ask), `removeAsks`. Listed in `WORKSPACE_TABLES` (downloaded as `caravan-asks.csv`, deleted with the workspace), with its README line in EN, PT-BR, FR and RU and a seed row in `lib/workspace-data.test-helpers.ts`.
- **Scope.** One standing ask per member per workspace, until withdrawn or seated. Not tied to a caravan week.
- **Member side.** `POST /api/w/[slug]/me/caravan` (`{action: "ask", role}` or `{action: "withdraw"}`, strict): `requireBoard`, the board and Caravans switches, an approved link (`meAccess`); the uid is the link's. 409 `left` when the member is no longer on the roster. `lib/private/caravan-asks.ts`: `caravanAskInput`, `ownCaravanAsk`, `sendCaravanAsk`, `caravanAskList`. The Me page (`/w/[slug]/board/me`) shows the "Caravan roles" card (`app/(private)/_ui/MeCaravan.tsx`) after the KvK roles card, only while Caravans is on: three choices (Coachman, VIP, Coachman or VIP) and "Ask my officers"; once asked, "You asked on {day}: {role}.", "Your ask ends when an officer gives you a seat, or when you withdraw it. To change the role, withdraw and ask again: that starts a new ask." and "Withdraw my ask". No position, no promise.
- **Officer side.** The Caravans page shows, below the week's caravans, "Asked for a role (n)" (`app/(private)/_ui/CaravanAsks.tsx`): newest-roster members with an open ask, oldest first, each with "Coachman · asked Mon, Nov 30". Each seat's picker (`RosterPicker`) lists, below the suggestions, "Asked for this role" ("Asked for a caravan role" for standby): the askers for that pick who qualify under the suggestions' rules (not away, no role in the 7 days before, not already in it), not already suggested, oldest ask first. Seating goes through the existing calendar edit, so the field versions and 409 are unchanged.
- **Suggestions.** `suggest()` takes the asks and puts the reason "Asked for this role" / "Asked for a caravan role" first among the reasons of a suggested asker. The ranking does not read the asks. `qualifying()` and `gaps()` were pulled out of `suggest()` so `askers()` applies the same rules.
- **Seat clears the ask.** `write()` in `lib/private/calendar.ts` deletes the asks of the uids it seats (Coachman or second seat) in the same transaction. Standby does not clear.
- **Analytics.** Browser event `ws_caravan_ask_sent` (`change` `ask` with `role`, or `withdraw`), in `lib/analytics/events.ts` and `docs/analytics/tracking-plan.md` (table row and Changed line). No name, no uid.
- **Copy.** EN, PT-BR, FR and RU: `calendar.asks.*`, `calendar.suggest.asked*` (`dictionary.calendar*.ts`, `dictionary.ru.ts`), `self.caravan.*` (`dictionary.self-report.ts`, `dictionary.ru.ts`), `data.file.caravan-asks`. Stamped with `scripts/i18n-check.ts --stamp`.
- **Tests.** `lib/private/caravan-suggest.test.ts` (+2): the reason is added and the ranking is identical with and without asks; the askers list applies the away and 7-day rules, the role match, oldest first, no repeats. `app/(private)/api/w/[slug]/me/caravan/route.test.ts` (new, 3): own uid only (a body naming a uid is 400, a pending link 403); an ask from another workspace never shows; standby keeps the ask, a seat clears it. `data-export/route.test.ts` expects `caravan-asks`. `member-session.test.ts` excludes the new member route from the officer walk.

## Decisions

- D179 (new). D178 gets a dated amendment.
- An ask for VIP matches the caravan's second seat, VIP or Guardian, whichever the officers run: the picker cannot know the kind before a member is seated in it.
- Officers seat "from the list" through each seat's picker, where qualifying askers are listed. The page list itself is read-only: a seat button there would need a caravan and seat chooser, a second picker.

## Deviations

- None from the task.

Docs corrected under "Docs stay true": `docs/GLOSSARY.md` (caravan ask), `docs/ARCHITECTURE.md` (calendar row: `caravan-asks.ts`, D179), D178 (dated amendment), decisions README, tracking plan.

## Verified

- `pnpm vitest related --run` on subsets: `lib/private/caravan-suggest.ts` reached 115 files, 811 tests, with one failure (the data download's file list), fixed; two lib files 70 files passed; lib plus app files 11 files, 45 tests passed.
- New tests: 7 in `caravan-suggest.test.ts` and 3 in `me/caravan/route.test.ts` pass.
- Deliberate breaks, one per rule, each failing its test and restored to the same hash: strict body removed (own uid), workspace filter removed (isolation), `removeAsks` on seat removed (seat clears), askers ranked first (never worse), askers without the 7-day and away filter.
- `pnpm check` on the final code: exit 0 (551 test files, 3,760 tests passed, 27 skipped).
- e2e (production build, own local Postgres): `desk-calendar`, `board`, `isolation`, `self-report` and a temporary screenshot spec (not committed): 48 passed, 3 skipped by design, exit 0.
- Screenshots at 360 px, light and dark: `/Users/danilordasilva/orca/workspaces/LAPTracker/wt/_shots/1130/` (member card empty, picked, asked; desk page; VIP picker).
- Persona review (officer running caravans, member on a phone, adversarial privacy and fairness): approved, no must-fix. Applied: the list moved below the caravans; the card says how to change the role. Not applied: a "Asked for VIP" label when the seat is a Guardian (kept as D179 says; open below).

## Open issues

- `pnpm vitest related --run` with the whole list of changed files answered "No affected test files found" (exit 0); with one or two files it runs (115 files for `caravan-suggest.ts`). I ran it on subsets; `pnpm check` runs the whole suite.

- With the second seat set to Guardian, a VIP asker still shows "Asked for this role". D179 treats a VIP ask as an ask for the second seat. If officers find this confusing, show "Asked for VIP" there.
- Askers who do not qualify this week (away, a recent role) show on the list but in no picker; a muted reason line could say so (review, nice to have).
- Changing the role resets the ask's date (withdraw, ask again). A "Change role" that keeps the date is a possible follow-up.

## Next

- Patch note for the release (`lib/patch-notes.ts`), by the orchestrator.

What was missing from the task prompt? Whether VIP asks also match a Guardian seat, and whether officers seat from the page list itself or from the picker.

PR: (added by the orchestrator)
