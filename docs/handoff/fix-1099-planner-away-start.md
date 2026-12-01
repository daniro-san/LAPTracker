# fix — Start from last known places copies one server (#1099)

## Built

- `lib/private/map-plan-start.ts`: "Start from last known places" copies one server, never a mix. The server is picked in this order:
  1. On a KvK plan, the server the owner set for the next KvK. This is D174's `events.fought_on_server`, read through `foughtEvents` for `nextKvk(now)`'s row.
  2. Otherwise, the server named by most of the newest roster's members' newest places (`pickServer`, which counts the newest stop of `nowMembers` once per member).
  3. If two or more servers tie at the top, or no newest place names a server, nothing is created. The officer is offered the choice instead.

  A member whose newest place names another server is listed "on another server". A place with no server named is still placed, as before.
- `lib/private/map-plan-rules.ts`: the create input takes an optional `server`: a number, or `"none"`. The server accepts the officer's pick only if it is among the options it offered. `"none"` is accepted only when no server was named.
- `lib/private/map-plan.ts` and `app/(private)/api/w/[slug]/map-plans/route.ts`: `createMapPlan` answers `{id}` or `{choose}`. The route returns `{ok, choose}` without creating a plan and without sending an action event.
- `lib/schema-map-plans.ts`: `MapPlanStart` gains `server` and `by` (`set`, `most` or `chosen`). Both are in the existing jsonb column, so there is no migration. A plan created before this change has neither field and reads as before.
- `app/(private)/_ui/MapPlanList.tsx` (`ServerChoice`) and `map-plan-client.ts`: after a `choose` answer, the form shows the tied servers, each with its member count ("Server 324 · members: 12"). When no server is named, it shows one button, "Start and list everyone". The form's hint states the rule.
- `app/(private)/w/[slug]/plans/[id]/page.tsx`: the start line names the server and the reason: "Copied server {server} only: …". When nobody was placed and a server was named, the line says "nobody had one there".
- Copy in EN, PT-BR, FR (`dictionary.map-plan.ts`) and RU (`dictionary.ru.ts`), with desk stamps for the new and changed keys.
- Tests (`lib/private/map-plan-start.test.ts`), one per behaviour:
  - home week;
  - away week by majority;
  - a tie or no server named shows a choice;
  - a KvK plan uses the set server, and a day-to-day plan keeps the majority (PGlite).

  Existing tests were updated for the new signatures.
- Docs stay true: `docs/decisions/D176-desk-map-plans.md` gets the dated amendment 2026-12-01d. It replaces the earlier rule, which listed a member as "on another server than their own". `e2e/desk-map-plans.spec.ts` now answers the no-server choice, because the seed has no tracker history.

## Decisions

- **Rule.** The issue asks for the majority rule. The task also names the KvK's set server. I use both: the set server first, but only on a KvK plan and only for the next KvK (`nextKvk`, the same lookup /admin's "Where we fought" card uses). A day-to-day plan made on a Friday before an attack would otherwise copy the opponent's server and come out empty.
- **D174 stays true.** The set server is only read. Nothing is inferred from places or written back to it.
- **No guess on a tie.** Members are counted once each by their newest place. One row's server is never trusted alone (spike #950).
- **No server named.** The choice is "Start and list everyone" or the existing "Start empty". I did not add a free server field, because there would be no places to copy anyway.

## Deviations

- None.

## Verified

- `pnpm vitest related --run` on the changed files: the first run had 2 failures in my new test, because it expected the wrong spot order. After the fix, the 3 plan test files passed: 13 tests.
- `pnpm check` via heavy.sh: exit 0. 3783 tests passed, 27 skipped. Prettier, ESLint, tsc, drift and i18n (desk: 3 languages up to date) all passed.
- Deliberate breaks in `map-plan-start.ts`. Each was restored, and the file hash was checked (91a757c7… before and after):
  1. Majority sorted the wrong way: the home-week and away-week tests failed.
  2. The old own-server rule: the away-week test and the set-server test failed.
  3. Set server ignored: the set-server test failed.
  4. Tie broken by taking the first server: the tie test failed.
- e2e via heavy.sh, on my own Postgres 18 cluster (port 54399) and my own app ports:
  - `desk-map-plans`: exit 0, 7 passed, 1 skipped (the phone-only test on wide).
  - `isolation`: exit 0, 37 passed.
- 360 px shots, light and dark, in `/Users/danilordasilva/orca/workspaces/LAPTracker/wt/_shots/1099/`:
  - hint;
  - tie (the route's answer stubbed, because the seed has no history);
  - no server named (real answer);
  - the plan's start line.

## Open issues

- **When the set server applies.** It applies only once the next KvK's event row exists, which is about a day before Start. Earlier in the week a KvK plan uses the majority, which is home until members move.
- **Away weeks on the e2e seed.** The e2e seed has no tracker history, so the majority and tie paths are covered by unit and PGlite tests only.

## Next

- No follow-ups required. Possible later step: a designer and user-persona look at the choice block, if the orchestrator wants it before the PR.

What was missing from the task prompt? Which KvK "the KvK's hand-set server" means (plans aren't tied to an event), and what "no data shows a choice" should offer when no server can be named.

PR: (added by the orchestrator)
