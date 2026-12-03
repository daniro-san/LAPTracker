# test — the unsaved-text Sign out test gets its own session (issue 958)

## Built
- `e2e/desk-account.spec.ts`, test "Sign out asks first while a notice is not saved…": it now signs in with a Lantern Keep officer session of its own per project and repeat, `signOutToken(project, repeat, "asks")`, before it opens the page. Before, it used the officer's main session (`TOKENS.a.officer`) from the file's `beforeEach`. If the unsaved-text question broke, its tap on Sign out ended that main session, and every later test on it failed too.
- `e2e/fixtures/seed-people.ts`: `signOutToken` takes a third argument, `flow`: `"ends"` (default, the desk-flows Sign out test, unchanged tokens) or `"asks"` (this test). `SIGN_OUT_FLOWS` lists both.
- `e2e/fixtures/seed.ts`: seeds the sessions of both flows: 18 Lantern Keep officer sessions (2 flows × 3 projects × 3 repeats), all for workspace user 1.

## Decisions
- Reused the existing `signOutToken` slot scheme instead of a new helper, so both Sign out tests take their sessions from one function.
- `POST /api/w/[slug]/logout` ends only the cookie's own session (`signOut` in lib/private/access), so a second token of the same officer user is real isolation.

## Deviations
- None.

## Verified
All e2e runs on my own Postgres 18 cluster (port 55958) and my own ports, through `orchestrator-tools/heavy.sh`.
- Run A, full suite, phone and wide, 3 workers: 187 passed, 12 skipped, 0 failed, exit 0.
- Run B, desk specs (`e2e/board.spec.ts`, `e2e/desk*`), phone and wide, `--workers=1` (one strict order; the Sign out test runs 8th on phone and 57th on wide of 98, so 90 tests run after it on the same worker): 90 passed, 8 skipped, exit 0.
- Deliberate break 1: `SignOutButton` signs out without asking (`tap = () => void signOut()`), rebuilt. Run C, same as run B: 2 failed (only this test, phone and wide), 88 passed, 8 skipped, exit 1.
- Deliberate break 2: same app break, and the test shares the main session again (its own sign-in removed). Run D, same as run B: 64 failed in 8 desk files (desk-account 16, desk-insights 16, desk-map-plans 9, desk 9, desk-drilldown 6, desk-kvk 4, desk-flows 2, desk-nav 2), 26 passed, 8 skipped, exit 1.
- Both files restored with `git checkout`; `shasum -c` matches the hashes taken before the break.
- `pnpm vitest related --run` on the 3 changed files: 3 passed. `pnpm check` on 778d8779: exit 0.

## Open issues
- Other shared sessions (not changed: none ends its session, so no trivial fix applies):
  - Each repeat's filler workspace session (`switchWorkspaceOf(r).token`) is used at the same time by desk-callout, desk-key, desk-notice, desk-posts and two desk-flows tests on phone and wide. They do not end it, but they write settings on that one workspace (Thefts switch, tracker key, posts, notices) while the others read it.
  - `TOKENS.a.officer` stays shared by about 15 specs, read-only now. `TOKENS.a.member` is shared by board.spec.ts, which only looks at Sign out.
- Local e2e on a fresh `initdb` cluster: `trust` or `scram-sha-256` auth makes every query fail with `08P01` (the Neon driver sends a cleartext password up front). Host lines need the `password` method. Not written down in the repo.

## Next
- If the filler-workspace writes ever cause flakes, give each writing spec its own filler workspace per repeat.
- Consider a line in the e2e docs on the `password` auth method for a local cluster.

What was missing from the task prompt? Which test "the sign-out test" meant: desk-flows' Sign out already had its own session; the issue's unsaved-text question is the desk-account test.

PR: (added by the orchestrator)
