# fix/979-debuggable-errors — errors say what failed and where in our code, never the text around it

## Built

- `lib/analytics/exception.ts` (new): one module for the browser and the server.
  - `describeMessage` turns a message into one fixed description from a closed list, matched against the engine's, Next's, React's, Node's or posthog-js's wording and never copied from it. A message on no list becomes "message not on the known list (see the frames)".
  - `safeType` keeps a built-in error name or a class name in an error's shape; anything else becomes `Error`.
  - `cleanFrames` keeps file, line, column and `chunk_id` only for our own frames. Every other frame keeps only its kind of file: `<page>`, `<extension>`, `<native>` or `<other>`. No frame keeps a function name that the engine did not write.
  - `sourceOf` sets `error_source` to `app`, `extension`, `browser`, `other` or `none`.
- `lib/analytics/sanitise.ts`: the browser's `before_send` uses the module above in place of `scrubMessage`, which was removed. A browser frame is ours when it is a same-origin `/_next/static/…js` URL of path characters only, exactly as the browser wrote it. `$exception_message`, `$exception_type`, `$exception_values` and `$exception_types` are rebuilt from the cleaned list, or dropped when the event has no list.
- `lib/analytics/server.ts`: a server frame keeps its place only when the build's chunk-id map (`globalThis._posthogChunkIds`) names its file, and the path is an absolute path of path characters only under `.next/server/`, ending in `.js` (`SERVER_BUNDLE`). Any other frame keeps only its kind of file. This commit, `fix(analytics): keep a server frame's place only for a chunk the build's map names`, fixes the review's should-fix (see Decisions).
- `lib/report-error.ts`: the server sends `safeType(name)` and a fixed description. A `QueryError` is sent whole only when it has the `databaseDown` flag and the exact shape `Database query failed: <operation> <tables> (<code>)`. `app_errors.detail` is unchanged.
- `lib/analytics/fingerprint.ts`: issue 978's page-document fingerprint now reads `<page>` frames, the type, the description and the engine-written function names.
- Tests:
  - `lib/analytics/exception.test.ts`: the message forms of each browser, and invented names, checked to give the same description whatever the name.
  - `lib/analytics/exception-wire.test.ts`: the real posthog-js request body.
  - `lib/analytics/server.test.ts`: one new test, "keep a place only for a frame in a chunk the map names: a message's frame-shaped line keeps none (issue 979)".
- Docs:
  - `docs/decisions/D115-…`: amendment 2026-12-05, which now includes the server frame rule and a "Known limits" paragraph.
  - `docs/analytics/tracking-plan.md`: the `$exception` rows and a changelog line.
  - `docs/ARCHITECTURE.md`: the import line for `lib/report-error → lib/analytics/exception`.

## Decisions

- **Should-fix from the privacy review: a server frame carrying message text.**
  - The fault: `framesOf` (`lib/report-error.ts`) reads the stack after the message only when it finds the current message in the stack. When the message was changed after the stack was read, the whole stack is read, so the old message's lines in a frame's shape (`at /var/task/.next/server/Bramble x.js:1:1`) are kept as frames. The earlier predicate accepted any absolute path containing `/.next/server/`, so such a line was sent with its path.
  - The fix: a server frame now needs a `chunk_id`. `stackFrames` sets that id only when the file is a key of the build's injected map, which holds only chunks that loaded. The frame also needs the fixed `SERVER_BUNDLE` path shape. A path alone no longer counts.
  - This was narrower than the state before the branch, which sent every path, so it was not a regression.
- **Trade-off:** a production build where posthog-cli's chunk-id injection failed (`scripts/sourcemaps.ts` logs this and does not fail the build) sends no server frame places, and its errors read `error_source: other`. Without injection those frames also have no uploaded maps, so they are not mapped back to our source anyway.
- `framesOf` itself was not changed. The frame filter is the boundary that decides what is sent, and `app_errors.detail` (for `/admin/errors` only, after `redactPrivate`) may keep the error's own text.

## Deviations

- None.

## Verified

- Adversarial privacy and security review (earlier on this branch, local production build, outside network blocked):
  - 62 cases per run, in Chromium with and without analytics consent, and in WebKit.
  - No member name, private field, typed text, token or email reached an error event.
  - Nothing went out to the network.
  - Our own errors kept their type and file:line:col.
  - The review found no must-fix and one should-fix (above), which is fixed. Its notes are in D115's "Known limits".
- `lib/analytics/server.test.ts`: 9 of 9 passed.
- Deliberate break: `ownServerFrame` was reverted to the old path-only rule (`chunk_id || path includes /.next/server/`). Only the new test failed (1 failed, 8 passed). The file was restored, and its SHA-1 matched before and after (`c12d420f…`).
- After the rebase onto `origin/dev`: `pnpm vitest related --run lib/analytics/server.ts lib/analytics/exception.ts lib/analytics/sanitise.ts lib/analytics/fingerprint.ts lib/report-error.ts lib/app-errors.ts` (heavy.sh) exited 0. 279 files passed and 3 were skipped; 2,129 tests passed and 23 were skipped.
- `pnpm check` (heavy.sh, on the final tree, handoff included) exited 0. 599 files passed and 5 were skipped; 4,109 tests passed and 27 were skipped. drizzle reported "Everything's fine", and i18n reported 17 public and 3 desk languages up to date.

## Open issues

- D115 "Known limits" lists cases the app does not produce today and that are accepted rather than guarded:
  - an error class name taken from data;
  - another origin's script that fakes our bundle's URL;
  - an error built to imitate a `QueryError`;
  - extra properties passed to `captureException` (our code passes only `boundary`);
  - a name typed as a URL path segment.
- `framesOf` reads the whole stack when the message changed after the stack was read. Since this change that no longer reaches PostHog, but `app_errors.detail` can keep those lines (after `redactPrivate`, for `/admin/errors`). This is unchanged from before the branch.

## Next

- After the release, check in PostHog project 741657 that server errors show `error_source: app` with `chunk_id` frames. If they show `other`, the build's chunk-id injection did not run: read the build log of `scripts/sourcemaps.ts`.
- Expect one new issue per error after the release, because every fingerprint changes once (tracking-plan changelog).

What was missing from the task prompt? Nothing blocking; whether a server frame without a chunk id should keep its place was left open, and I chose to drop it (see Decisions).

PR: (added by the orchestrator)
