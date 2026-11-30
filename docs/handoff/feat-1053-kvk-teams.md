# feat: suggested reinforcement teams around each lead on the KvK plan (issue 1053)

## Built

- `lib/private/kvk-teams.ts` (new, pure):
  - `suggestTeams(members, teams)`: for each team with nobody in it, 2 to 4 people (`TEAM_MIN`, `TEAM_MAX`). Their top squads must be within `BAND`: the weakest is at least 80 % of the strongest. The pool leaves out members who are away, already in a team, have no squad reading, or have `usual === false`. `usual === null` (not enough readings) does not keep anyone out (D75). Heavier leads get the heavier groups. A lead with no possible group gets no suggestion.
  - `notGrouped`: members who are not away, are in no team and have no squad reading, in name order.
  - `proposedLeads(roles, rallyNames)`: the people of a role named "Rally lead" in any desk language, ignoring case and spaces.
  - `oneTeamEach`: a person is in one team at most, as a lead or as a reinforcer.
- Storage: `kvk_plans.teams jsonb not null default '[]'` (`KvkTeam {lead, uids}` in `lib/schema-calendar.ts`). Migration `drizzle/0105_kvk_plan_teams.sql`, made with `pnpm db:generate --name kvk_plan_teams`. The existing `roles` jsonb holds named roles, so storing teams there would have needed a fake role. A column was the simpler fit.
- `lib/private/kvk-plan.ts`:
  - The save input takes optional `teams`: at most 20, each with at most 4 uids, and one team per person (zod `refine(oneTeamEach)`).
  - A save that leaves `teams` out keeps the stored ones. This is how the officer's Confirm of an ask (`answerKvkClaim`) leaves teams alone.
  - Every lead and reinforcer must be on the newest roster, or the save gets 400 `invalid`.
  - The view returns `teams`. A team whose lead left the roster is dropped, and people who left are dropped from their team.
  - "Make the message" passes the teams to `planMessage`.
- `lib/private/kvk-plan-message.ts`: after the role lines, one line `Team {lead}: A, B` per team that has people. Teams are in their leads' name order and people in name order. Names only.
- `lib/private/kvk-claims.ts`: `MeKvkView.team` holds the member's own team only: `{lead, names, leading}`, names only. It is null when the member is in no team, or leads a team with nobody in it.
- UI:
  - `app/(private)/_ui/KvkTeams.tsx` (new): the "Teams" section under the roles. It has:
    - Suggest teams, shown only while the Squads switch is on;
    - Add a lead;
    - a card per team: chips with ×, "Suggested" tag, Accept / Clear, Add people (up to 4), Remove this team;
    - "Not grouped yet (no squad reading): …".
  - `app/(private)/_ui/KvkPeopleSheet.tsx` (new): the "Add people" sheet moved out of `KvkPlanEditor.tsx` and shared by roles and teams. A per-member `state` decides the label: add, "In this role" or "In a team".
  - `KvkPlanEditor.tsx` holds the teams with the roles and sends them on Save. Save is off while a suggestion is neither accepted nor cleared ("Accept or clear the suggested teams before you save.").
  - `calendar/kvk/page.tsx` passes the teams, the rally role names of every desk language, the KvK's hour and the picker members' `squad` and `usual`.
  - `MeKvk.tsx`: "Your team" under the roles, with "You reinforce {lead}. Your team: …", "You reinforce {lead}." or "You lead a team. They reinforce you: …".
- Copy: 25 keys (`kvkPlan.teams.*`, `kvkPlan.message.team`, `meKvk.team*`) in EN, PT-BR, FR and RU. Translator subagents worked in this worktree only, then `pnpm i18n:stamp`. Each translator added glossary rows ("team"; RU also "lead" = Ведущий, kept apart from the R5 Leader).
- `lib/repo/full-answers.test.ts`: `kvk_plans.teams` is added to the approved jsonb columns. It holds officer-chosen uids, not an upstream answer.

- Docs: a dated amendment to D161 (2026-11-30b) describing the teams. Under "Docs stay true", `docs/GLOSSARY.md` changes: "usual hours" and "top squad (tracker)" now also name the suggested teams, and there is a new "team (KvK plan)" row.

## Decisions

- "12:00 ST in their usual hours" is the KvK entry's own hour, through the view's existing `usual` (`usualAt` at `placed.minute`). For the weekly KvK that is 12:00 ST.
- `BAND` is 0.8: in one team the weakest top squad is at least 80 % of the strongest. Team size is `floor(pool / open teams)`, clamped to 2–4, so the people available are spread over the leads.
- Suggestions are computed in the browser from the members the page already has. The officer is editing leads and roles before Save, so a server call would need the unsaved plan anyway. The squad figures were already on the officer's page (picker lines, D161 amendment of 2026-11-30). No figure is rendered in the Teams section.
- When the Squads switch is off, the Suggest button and the "not grouped yet" list are hidden, because nobody would have a squad reading. Teams can still be made by hand.

- Rebase on #1073 (2026-11-30): the role picker's `ws_kvk_plan_picker_opened` event is kept. The shared sheet (`KvkPeopleSheet.tsx`) reports to `onClose(picked)` whether anyone was added, and `RoleSheet` in `KvkPlanEditor.tsx` sends the event with `role_picked`, as before. The team sheets send no event, so the event still means "a role's Add people sheet closed", as `docs/analytics/tracking-plan.md` says.

## Deviations

- The task said "the KvK plan and board e2e specs". The repo has no KvK plan e2e spec (`desk-map-plans.spec.ts` is the map plan). I ran `board.spec.ts`, `desk-calendar.spec.ts` (it links the plan) and `desk-map-plans.spec.ts` at 360 px. I did not add a new e2e spec.
- Elixir teams are not built; they are a follow-up (task scope).

## Verified

- `pnpm vitest related --run` on the 13 changed source files (532 test files, because the schema changed): 3604 passed, 1 failed (`full-answers.test.ts`, the new jsonb column not yet approved). Fixed; then 27/27 in the four focused files (`kvk-teams.test.ts`, `kvk-plan.test.ts`, `me/kvk/route.test.ts`, `full-answers.test.ts`).
- 11 deliberate breaks, each failing its test, each restored with `git checkout` and `git diff --quiet` clean: band, usual hours, not grouped, rally name in any language, one team each, keep teams on a save without them, team people on the roster, message team line, message privacy, own team only, member-page privacy.
- Privacy tests: squad markers (87,654,321 and 76,543,210 in the message test; 64,200,101–103 on the member page) do not appear in the notice text or the member's card JSON, and neither do uids, "power" or "squad".
- e2e, phone project (360 px), production build of the feature commit, on a local cluster: `board.spec.ts`, `desk-calendar.spec.ts`, `desk-map-plans.spec.ts`: 5 passed, exit 0. A first run failed all 5 with `08P01` because my test cluster used `trust` auth; the Neon driver needs `password` auth (as `scripts/db-local.mjs` sets up). That was not a code problem.
- Screenshots at 360 px, light and dark, from a temporary spec (not committed; squads and a plan inserted by psql into the e2e database):
  - the desk's Teams section after "Suggest teams": two suggested teams of 3, each with Accept / Clear;
  - "Not grouped yet (no squad reading): Esk Vale, Nyla Fairweather";
  - the member's "Your team: You reinforce Bramblewick. Your team: Fennick Lowe, Galen Thorne".
- `pnpm check` on the final tree: see the build report.

## Open issues

- The KvK reminder post (catalog post 6) still lists roles only, not teams. Whether it should name teams is the owner's call.
- A role confirm (`answerKvkClaim`) can put a person into a role who is also in a team. Roles and teams are independent by design; nothing checks overlap.

## Next

- Elixir Scramble teams with the same `suggestTeams` (issue 1053's second half).
- Optionally, teams in the KvK reminder post.

What was missing from the task prompt? The name of the KvK plan e2e spec: none exists, so I ran the closest specs.

PR: (added by the orchestrator)
