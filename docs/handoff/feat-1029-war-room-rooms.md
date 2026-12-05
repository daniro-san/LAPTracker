# feat/1029-war-room-rooms

Part of #1029. PR 1 of the build plan in docs/decisions/D187-war-room-for-a-pact.md: rooms and membership. The map, the plans and the alliance centre come in later PRs.

## Built
- Tables (migration `drizzle/0115_war_room.sql`, schema `lib/schema-war-room.ts`):
  - `war_rooms`: id, `request_id` (unique, makes a repeated Start return the same room, D100), created_at, changed_at.
  - `war_room_alliances`: room, `union_id`, state `invited` or `accepted`, invited_by (an alliance), invited_at, accepted_at.
  - `war_room_votes`: room, target alliance, voting alliance, opened_at, cast_at. Both alliances reference `war_room_alliances`, so a ballot is deleted with either row.
- `lib/repo/war-rooms.ts`: the membership rules. Each write locks the room row first (`select … for update`).
  - Cap of 10 alliances, pending invites counted.
  - Only an accepted alliance can invite or vote.
  - Leave, Decline and removal delete the alliance's row. When the last accepted alliance goes, the room is deleted.
  - Removal needs more than half of the other accepted alliances (`votesNeeded`), and happens only when a cast ballot reaches it: a leave or a decline removes nobody. With two in, nobody can be removed. A vote ends 7 days after its first ballot.
  - `leaveEveryRoom`: called by the workspace purge, so a deleted workspace counts as leaving.
  - `purgeOldWarRooms`: called by the daily tick; deletes a room 30 days after its last change. Joining, leaving and removal are changes; an invite is not.
- `lib/private/war-room.ts`: reads and writes for the desk, the zod input, and `boardWarRooms` for the members' board (it checks the flag itself).
  - An invite's inviter is named by its tag even after it left the room.
  - A room is shown only to an alliance that accepted it. An invited alliance sees only its invite card.
  - Alliances are named by tag (then name, then id), never by member.
- `POST /api/w/[slug]/war-room`. Actions: start, invite, accept, decline, leave, vote.
  - Order of checks: slug, same origin and JSON, zod, `requireWorkspace` (401), the `war-room` flag (404), the Insights switch (403), then `privately`.
  - A read-only seat is refused by the existing seat check.
- Pages, behind the flag and the Insights switch:
  - `/w/[slug]/war-room`: invites, your rooms, start a room.
  - `/w/[slug]/war-room/[room]`: alliances in the room and invited, invite, removal votes, leave.
  - Insights links to the war room when the flag is on.
  - Buttons sit in `data-write`, so a read-only seat sees the pages without them.
  - Leave, Decline and a vote ask once before they send, in the shared `AskSheet` ("Not now" first and focused; Escape and back answer no).
- Members' board: inside `ph-no-capture`, one line per room the alliance has accepted and that has another accepted alliance (D187's wording).
- Retention: `war_room_alliances` and `war_room_votes` are in `WORKSPACE_TABLES` with the `union` scope.
- Words: 52 desk keys in `lib/private/dictionary.war-room.ts`, English, pt-BR, French and Russian, stamped. The glossaries gained the war room rows.
- Flag: `war-room` in `lib/flags.ts`, off. It is on in e2e (`e2e/env.ts`).
- Tests:
  - `lib/private/war-room.test.ts`: 11 tests, one per rule (added after the PR review: leave and decline remove nobody, a repeated start, the board line and its flag).
  - `app/(private)/api/w/[slug]/war-room/route.test.ts`: 3 tests.
  - `e2e/desk-war-room.spec.ts`: start, invite, accept and leave, on the phone project.
  - The member-session fixture, `truncateAll`, and the `seedEverything` purge fixture gained the new tables.

## Decisions
- Rooms are keyed by `union_id`, not workspace, so a tracked alliance with no desk can be invited (D187 decision 2). Only alliances on the tracked list can be invited.
- No "left" state. Leaving deletes the row, so nothing of a former member stays. This is recorded in the D187 amendment of 2026-12-05b.
- "One tap" in D187 means no wait and no other alliance's say. Leave, Decline and a vote ask once first, because DESIGN.md says nothing is deleted on one tap and the designer and allied war lead reviews asked for it. This is recorded in the D187 amendment.
- The invite card lists the other pending invites and says what the room sees: the tag, the alliance's area (one centre, never a member's place), and the plans.
- An open removal vote on an alliance is shown to that alliance.
- The members' board line ignores the Insights switch: members should know which alliances can see the alliance's area.

## Deviations
- The rows hold alliances, so the same-workspace foreign keys of other workspace tables do not apply. The retention scope is `union`.
- No analytics events in PR 1: `ws_action` carries the alliance's tag (D187 amendment 2026-12-05b).
- No rate limit on the route, the same as the other desk write routes.
- An officer of another workspace gets 401 `signed_out`, as on every desk route, where D187 says 404.
- Migration number: the task named 0116. After #1256 merged 0114, the branch was rebased and the migration regenerated by drizzle-kit as 0115 (journal idx 115, `0115_war_room`, snapshot with 0114's columns), at the orchestrator's request.

## Verified
- Deliberate breaks, each restored and the file hash checked (after the PR review, three more, each failing its test: a leave that re-counts open votes, a repeated start answered for any alliance, the board line without its flag):
  - eight rules: cap, majority, expiry, two alliances, leave, workspace delete, purge, non-member;
  - after the review fixes, two more: the invite card's other invites, and the vote shown to its target.
  - Each break failed its test.
- `pnpm vitest related --run` on the changed sources:
  - first run: 599 files, 4113 tests passed;
  - after the review fixes: 176 files, 1270 tests passed.
- `war-room.test.ts` 8 of 8, `route.test.ts` 3 of 3.
- E2E `desk-war-room` on the phone project, fresh build, local Postgres 18: passed, after the confirm step too.
- Screenshots in `/Users/danilordasilva/orca/workspaces/LAPTracker/wt/_shots/war1/`, at 360 and 1280, light and dark: list, room pending, invite card, room accepted, list with a room, the Leave and Decline questions; the board at 360.
- `pnpm check` on the final code: passes (Vitest 599 files, 4113 tests passed, 27 skipped; drizzle drift check clean; i18n public and desk up to date).
- Reviews: designer, adversarial security and privacy, allied war lead.
  - Applied:
    - the ask-once step;
    - the Invite pick clears after an invite;
    - a vote shown to its target;
    - the other invites and what is shared on the invite card;
    - the room id bound (a 500 before, now a 400);
    - the vote section hidden while the alliance is alone.
  - Security found no must-fix item. Authorization, locking, idempotency and the vote count were checked sound.

## Open issues
- An invite cannot be withdrawn. A removed alliance's invites stay and count toward the cap until accepted, declined or purged.
- No limit on rooms per alliance; an alliance can invite another into many rooms.
- No vote screenshot: the seed has two desks, and a vote needs three accepted alliances.

## Next
- Deferred from the review of PR 1258:
  - a cap on rooms per alliance (review item 3);
  - the members' board's war room queries (item 5);
  - `leaveEveryRoom` reads the rooms before it locks each one, a race with a change in between (item 8);
  - the purge's row count: `purgeOldWarRooms` counts rooms, not every row deleted (item 9).
- Withdraw an invite (by the inviting alliance or any member), and drop a removed alliance's pending invites.
- Tag-free analytics events for "measure after release".
- The map, the alliance centre (D187's centre reconstruction follow-up) and the plans: PRs 2 and 3 of the build plan.
- Remaining review suggestions, not applied:
  - the desk nav highlights Insights on the war room pages;
  - the board line mixes "our area" and "your base" (D187's wording, kept verbatim);
  - a shorter "only your alliance so far" title;
  - a gap between the select and the button at 1280;
  - a hint on the disabled Start and Invite buttons;
  - a simpler 30-day line; "started by" on a room; Your rooms above Start;
  - simpler words for "read every day" and "ST";
  - notifications for invites and votes.
- The owner creates the PostHog flag `war-room`, off.

Docs corrected under "Docs stay true": D163 (D187's amendment, verbatim), D187 (amendment 2026-12-05b), docs/GLOSSARY.md (war room), docs/ARCHITECTURE.md (the war room feature row).

What was missing from the task prompt? Whether D187's "leaves at once with one tap" overrides DESIGN.md's "nothing is deleted on one tap"; I read it as "no wait and no vote" and added the ask-once step.

PR: (added by the orchestrator)
