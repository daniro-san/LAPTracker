# feat: members ask for a caravan role, officers see who asked (issue 1130, D179)

Closes #1130. New decision D179 (amends D178 with a dated note). Migration `0107_caravan_asks` (dev's latest was `0106_map_plan_start`).

## Built

- **Storage.** `caravan_asks(workspace_id, uid, role, asked_at)` in `lib/schema-calendar.ts`, primary key (workspace, uid), `role` checked to `coach`, `vip`, `either`, cascades from the workspace. `lib/repo/caravan-asks.ts`: `asksOf`, `askOf`, `addAsk` (asking again keeps the first ask), `removeAsks`. Listed in `WORKSPACE_TABLES` (downloaded as `caravan-asks.csv`, deleted with the workspace), with its README line in EN, PT-BR, FR and RU and a seed row in `lib/workspace-data.test-helpers.ts`.
- **Scope.** One standing ask per member per workspace, until withdrawn or seated. Not tied to a caravan week.
- **Member side.** `POST /api/w/[slug]/me/caravan` (`{action: "ask", role}` or `{action: "withdraw"}`, strict): `requireBoard`, the board and Caravans switches, an approved link (`meAccess`); the uid is the link's. 409 `left` when the member is no longer on the roster. `lib/private/caravan-asks.ts`: `caravanAskInput`, `ownCaravanAsk`, `sendCaravanAsk`, `caravanAskList`. The Me page (`/w/[slug]/board/me`) shows the "Caravan roles" card (`app/(private)/_ui/MeCaravan.tsx`) after the KvK roles card, only while Caravans is on: three choices (Coachman, VIP, Coachman or VIP) and "Ask my officers"; once asked, "You asked on {day}: {role}.", "Your ask ends when an officer gives you a seat, or when you withdraw it." and "Withdraw my ask". No position, no promise.
- **Officer side.** The Caravans page shows "Asked for a role (n)" (`app/(private)/_ui/CaravanAsks.tsx`): newest-roster members with an open ask, oldest first, each with "Coachman · asked Mon, Nov 30". Each seat's picker (`RosterPicker`) lists, below the suggestions, "Asked for this role" ("Asked for a caravan role" for standby): the askers for that pick who qualify under the suggestions' rules (not away, no role in the 7 days before, not already in it), not already suggested, oldest ask first. Seating goes through the existing calendar edit, so the field versions and 409 are unchanged.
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

## Verified

(filled after the runs)

## Open issues

- `pnpm vitest related --run` with the whole list of changed files answered "No affected test files found" (exit 0); with one or two files it runs (115 files for `caravan-suggest.ts`). I ran it on subsets; `pnpm check` runs the whole suite.

## Next

- Patch note for the release (`lib/patch-notes.ts`), by the orchestrator.

What was missing from the task prompt? Whether VIP asks also match a Guardian seat, and whether officers seat from the page list itself or from the picker.

PR: (added by the orchestrator)
