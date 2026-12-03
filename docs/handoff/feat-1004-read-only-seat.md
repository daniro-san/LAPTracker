# feat/1004-read-only-seat — a read-only desk seat, and Remove/Block on the /admin allowlist (issue #1004)

## Built

- **Seat on the allowlist.** `workspace_users.allowlist_seat` (`officer` | `read_only`, default `officer`) and a third session tier `read_only` (migration `drizzle/0109_read_only_seat.sql`). `deskTier` (`lib/private/sign-in.ts`) gives the entry's seat; a leadership role always gives the officer's desk. Saving an entry with another seat ends that person's sessions (`allowUser`, `lib/repo/workspaces.ts`).
- **One guard, default deny.** `requireWorkspace` and `requireBoard` (`lib/private/access.ts`) refuse a read-only seat everything except a page's render (`pageReader(await cookies())`) and the reads in `SEAT_READS` (method and exact path) plus `GET /img/notice/<id>`. `requestCookies(request)` (`lib/private/http.ts`) carries the method and path. The refusal is thrown as `Refused(403, "read_only")` (`lib/route.ts`); `withContext` answers it, so no route can answer it as anything else. The Discord command refuses the seat (`officerOf`, `lib/private/discord-interaction.ts`). Notice picture download is refused to the seat (`lib/private/notice-picture.ts`).
- **UI.** A line at the top of every desk page for the seat ("Read-only access. …", EN/PT-BR/FR/RU, `lib/private/dictionary.seat.ts`). It carries `data-seat="read-only"`; one rule in `app/globals.css` hides every element marked `data-write`. About 60 write, copy, download and export controls carry `data-write` (`CopyButton` and `SaveRow` once for all their uses). The seat's frame leaves out "Your settings" and "Send feedback"; Members leaves out its head actions; the debrief's card download is hidden.
- **Who can open the desk (#621's list).** Alliance settings card for every desk session: names, Officer or Read-only (read-only listed after officers), the allowlist end (`lib/repo/desk-people.ts`, `lib/private/desk-access.ts`, `app/(private)/_ui/DeskAccessCard.tsx`). A read-only seat's Alliance settings shows only this card and one line.
- **/admin.** Each allowlist entry shows its seat and end, with Remove and Block behind a confirmation and the PIN (`POST /api/admin/workspaces/allowlist/remove`). The allowlist form has a Seat choice. "Sign out users" counts read-only seats with officers and labels them. English only.
- **Decision D181**, D71 and D105 amendments, glossary row "read-only seat", CONTRIBUTING's test row.

## Decisions

- Renumbered D180 to D181 after the rebase: #989 took D180 (`D180-member-role-allow-list.md`). Migration 0109 kept (origin/dev ends at 0108).

- D181 (new). The rule lives in the doors, keyed on the request's method and path, default deny; a new route is refused to the seat until it is listed in `SEAT_READS`.
- Refused to the seat although they write nothing on the desk: AI drafts (Translate, thanks draft), screenshot reading, recruit check (they spend), push subscription, "Send feedback", own profile rename. Reason: "changes nothing" read literally, and spend is a change.
- The read-only seat's Alliance settings shows only "Who can open the desk": every other card there is a setting to change.
- Block = Remove + `blocked = true`; "Lift the block" is Remove on a blocked row (no separate Unblock route). Remove resets the seat to officer, so a removed person added back with "Keep" comes back as officer (the Keep option says a new entry is officer).
- Saving an allowlist entry with no seat keeps the stored seat (security review).

## Deviations

- Issue #621's card is built in its read-only form only (names, seats, every officer sees it). The R5's Remove with undo from #621 is not built: removing stays on /admin.
- The issue says "a read-only session gets 403 on each export route": the debrief card is a GET, refused by the door's default deny (it is not in `SEAT_READS`), tested in `lib/private/sign-in-seat.test.ts`.

## Verified

All through `orchestrator-tools/heavy.sh`, on the code of the final commit (only this handoff changed after):
- `pnpm vitest related --run <changed files>`: exit 0, 567 files passed, 5 skipped; 3,913 tests passed, 27 skipped (after the rebase onto origin/dev).
- `pnpm check`: exit 0 (same counts, after the rebase).
- `pnpm exec playwright test e2e/desk.spec.ts e2e/isolation.spec.ts` (fresh build, own Postgres cluster and ports): exit 0, 47 passed, 2 skipped (the read-only test runs on phone only).
- Deliberate breaks, each restored and checked by hash: door seat check removed (48 route checks failed); read-only mark forced to Officer (the list test failed); hiding CSS rule removed (the e2e saw 2 visible `data-write` controls); seat-keeping removed (the seat test failed).
- Reviews. Adversarial security review: APPROVE after one fix (moving an entry's date reset a read-only seat to officer; fixed in 9ba20615 and re-checked). Officer persona review: APPROVE; wording, the "who removes access" line and the list order were applied in e199e387.

## Open issues

- `.claude/rules/private.md` still names the desk column "officers, `requireWorkspace`"; read-only seats see the same desk fields (D181). Not edited here because it is a harness file; the orchestrator may want to add "and read-only seats".
- A control that writes and was missed by the `data-write` pass shows to the seat and fails with 403 (no change happens). The e2e checks Home, Members, Calendar, Notices, Roll call and Insights only.
- The read-only seat is not shown in "On the desk now" (officer sessions only). The persona review found it acceptable because the seat is in "Who can open the desk".
- The members' board, opened by a read-only seat, still shows its own "Send feedback", which answers 403.
- The share target answers a read-only seat with `403` JSON, not the usual redirect home (security review note).
- The seat can use the workspace's KvK timeline rate limit (kvk-map POST is an allowed read); any officer can too.

## Next

- #621's remaining part: the R5's Remove with confirmation and undo on "Who can open the desk".
- Extend the e2e's page list (Plans, Thefts, Follow-up, Requests, Start here) if a missed control turns up.

What was missing from the task prompt? That #621's list did not exist yet, so the owner's "the access list shows the read-only mark" needed the list itself to be built.

PR: (added by the orchestrator)
