# feat/1246-delete-spam-request — Delete as spam on /admin's waiting Desk requests (2026-12-04)

Issue #1246, follow-up of #1244 / PR #1245 (D185 amendment).

## Built

- **/admin → New alliances → Requests.** Each waiting request has "Delete as spam" after Approve and Decline. It uses the shared D123 parts from `app/(private)/_ui/DeleteRecord.tsx`:
  - `DeleteButton` asks first: "Delete the request from {player} for {alliance} as spam?" Under it: "It leaves this list, and {alliance} can send a new request at once. They are not told: their request page still says it is waiting." The buttons are "Keep it" (main, focused) and "Delete".
  - `UndoLine` then shows "Request from {player} deleted as spam." with Undo, in the row's place.
  - With no PIN saved in the tab, the existing PIN sheet asks for it first, as the other buttons of the card do.
- **Route.** `POST /api/admin/invites` takes `{action: "delete", request_id, delete_id, undo?}`, PIN only (`lib/admin-invites.ts`). It answers 404 `not_found` when the request is not waiting or the Undo is too late.
- **Repo.** `deleteRequest` in `lib/repo/alliance-invites.ts` calls the shared `softDeleteWhere` / `undoDeleteWhere`. Only an undecided request can be deleted.
- **Reads that skip a deleted request:**
  - `hasRequestOnFile`, the per-alliance limit;
  - `decideRequest` and `approveRequest`;
  - the admin action's request lookup, which answers 404;
  - `listRequests`;
  - `countWaitingRequests` ("Needs you").
- **The requester.** Their page (`requestView`) is unchanged: it still says the request is waiting. No message is sent.
- **`lib/repo/trash.ts`.** A new `OwnerTrashable` table type and `OwnerTrashBy` (no `userId`) are added as overloads of `softDeleteWhere` and `undoDeleteWhere`. On an owner's table, Undo is tied to the delete's request id only, because the PIN has no account. A workspace table still needs `TrashBy` with `userId`; the overloads keep the two apart.
- **Migration** `drizzle/0113_spam_request_delete.sql`, generated with drizzle-kit as the next number after `0112_record_undo`. It only adds two nullable columns to `access_requests`: `deleted_at timestamptz` and `delete_request_id text`. Adding a nullable column with no default does not rewrite the table, so the row count does not matter. I expect production to hold a handful of rows at most: the public form is new, its link is behind the `request-desk-link` flag, which is off, and rows are purged after 30 days. I did not query production.
- **Decisions.** Dated amendments to D123 and D185.

## Decisions

- **No `deleted_by` column.** The owner behind the PIN has no account, so a column that is always null would record nothing. The delete keeps when (`deleted_at`) and under which request id (`delete_request_id`).
- **The requester sees "waiting".** "The requester gets no notice" is read as: nothing changes on their side. A spammer's own page keeps saying waiting, so it does not invite a new try. The real leadership, on another browser, can send a new request at once.
- **Audit trail.** /admin has none. I searched `lib/schema*`, `lib/repo`, `app/_ui/admin` and the docs for an audit or admin log table and found none. No audit trail was added.
- **No refresh after the delete.** A refresh would drop the row, and its Undo line with it. "Needs you" updates on the next page load.

## Deviations

- To keep `adminInviteAction` under the complexity limit of 12, I moved the existing Cancel branch into its own `cancel()` function. Its behaviour is unchanged.

## Verified

- `pnpm vitest related --run` on the 9 changed code files, through heavy.sh: exit 0, 4,076 passed and 27 skipped. The suite ran in full because `drizzle/**` is a rerun trigger.
- New tests in `app/api/admin/invites/route.test.ts`, one per behaviour. Each was caught by one deliberate break; the files were restored and their sha1 matched before and after:
  1. "a deleted request no longer blocks a new one for its alliance". Break: `live()` removed from `hasRequestOnFile`. Result: 1 failed.
  2. "Undo makes it count again". Break: the undo branch soft-deletes instead. Result: 1 failed.
  3. "needs the admin PIN". Break: the route's `auth.ok` check removed. Result: this test and the existing PIN test failed.
- `pnpm check` through heavy.sh on the final commit: see the report.
- **Local production build.** It ran with my own Postgres, a temporary Playwright spec (not committed) and the phone project at 360 px. The spec deleted, took the Undo, deleted again and reloaded: the request was gone from the list. Screenshots in light and dark, saved in `wt/_shots/spam1246/`:
  - `1-action-*`: the action;
  - `2-question-*`: the question;
  - `3-undo-*`: the Undo line.

## Open issues

- **A race.** A real request sent within the 60 s Undo window, followed by an Undo, leaves two waiting rows for one alliance. This is the same accepted race as in D185's amendment: a second row for the owner, no access for anyone.
- **No analytics event.** The desk's deletes report `delete` / `undo_delete` (D123); /admin's card tracks only `admin_workspace_approved`. None was added here.

## Next

- If spam grows: a "delete every waiting request from this address" action. It would need the address, which D130 does not store today.

What was missing from the task prompt? Nothing blocking. It did not say what the requester's own page should show after a delete; I kept "waiting" (see Decisions).

PR: (added by the orchestrator)
