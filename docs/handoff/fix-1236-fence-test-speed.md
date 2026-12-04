# fix/1236-fence-test-speed

## Built
- `lib/private/roster-fields.test.ts`: `code()` keeps each file's comment-stripped source in a Map for the run. The issue 1188 walk starts from every route handler and Server Action and visits the same modules each time. Before this change it read and stripped each module again on every visit.

## Decisions
- Made the test faster instead of raising its 10 s limit (issue 1236).

## Deviations
- None.

## Verified
- **Speed:** the issue 1188 test took 3,618 ms before and 771 ms after, on the same machine, run on its own.
- **Deliberate break:** `app/api/events/route.ts` was made to import `app/(private)/_ui/desk-door`. The test failed and named that file. The file was then restored.
- **Checks:** `pnpm check` passes.

## Open issues
- The two other tests named in #1236 are still slow under load:
  - `lib/queries/kills.test.ts`, the 100 generated events;
  - `app/api/tick/public-reads.test.ts`.

## Next
- The rest of #1236: those two tests.

What was missing from the task prompt? Nothing; the orchestrator fixed this test because it blocked every PR under load.

PR: (added by the orchestrator)
