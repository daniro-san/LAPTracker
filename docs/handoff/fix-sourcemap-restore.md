# fix/sourcemap-restore — the source-map step trusts the CLI for nothing (#979)

## Built
- `scripts/sourcemaps.ts`: `posthog-cli sourcemap process` runs on temporary copies of the scripts and maps of `.next/static` and `.next/server`, never on the shipped files. The CLI starts in its own process group. When it ends, or at the 120 s limit, the group gets SIGTERM, then SIGKILL after 2 s. If any of it is left 2 s after that, the build fails. A copy is used only after exit 0 with no signal, with the same scripts as Next built, with no `.posthog-delete` file left, and when every changed script is its original plus the CLI 0.20.0 header and `//# chunkId=` comment, less its last map comment, with its map gone. Both directories' changes are written, or neither. A failed write puts back every chunk already written. Every `*.map` and `*.map.<pid>.posthog-delete` is deleted, with or without the key. Last, every script is read again and must be what Next built or the checked change, with no map left; otherwise the build fails. `finishSourceMaps` is now async, and its third parameter is the CLI command (a stand-in in tests).
- `scripts/sourcemaps.fake-cli.mjs`: a stand-in for the CLI for the tests, in 0.20.0's order and format. Its hanging modes end on their own after 5 s (child) and 10 s (parent), so a broken stop cannot leave one running.
- Review follow-up: on Linux the group check reads `/proc/<pid>/stat` and skips members in state `Z` or `X`, so an unreaped zombie under a non-reaping PID 1 does not fail the build. Any other state counts as running. A test case (c2) covers a chunk cut short after an intact header, with its map deleted and exit 0.
- `scripts/sourcemaps.test.ts`: rewritten for the stand-in. Cases (a) to (f), env and args, no key, a failed write, a map that can't be deleted, no temp folder.
- D115: dated amendment 2026-11-29.

## Decisions
- Copy, verify, publish, chosen over two other options. (1) Back up every JS and CSS file and restore it after the group is gone: smaller, but it cannot tell a crash that exits 0 from a success, so it still trusts the CLI. (2) Turn the upload off: it is safe, but the owner wants traceable errors (#979). Its removal from Vercel is the urgent-release path below.
- CSS is not copied. The CLI uploads only JavaScript maps, and the shipped CSS keeps its map comment (the map is deleted).
- If directory 1 fails, directory 2 is not run (both or neither).

## Deviations
- None from the task.

## Verified
- `pnpm vitest related --run scripts/sourcemaps.ts`: 11 passed.
- Breaks, one per rule, each caught and then restored (sha256 `5c9a4a22…`): CLI on the shipped folder (8 failed), signal only the leader (1), no content check (1), keep the first folder's changes (2), `.posthog-delete` not matched (1), no rollback (1, caught by the final proof).
- A real-size build (copy of the review evidence, 3,729 files, hashes checked; load average 25–28): no key 156–199 ms; key with a CLI that changes nothing 738–947 ms; key with the stand-in injecting 1,035 real chunks 1,133–1,344 ms (the stand-in's own work included). Extra disk while it runs: 260 MB (scripts and maps), deleted at the end.
- Review follow-up: the reviewer's break (accept any changed script that starts with the header) now fails 1 of 12 tests; break 2 (signal the leader only) fails 1 of 12, and its stray child had ended 12 s later.
- `pnpm check` on the committed tree: passed (466 files, 2,689 tests). The breaks ran before a refactor for the lint complexity rule that only moved code into `copyScriptsAndMaps`, `runEach`, `deleteMaps` and `prove`; the 11 tests passed again after it.

## Open issues
- Not proven on Vercel's Linux: process-group signals and `kill(-pgid, 0)` behave the same in POSIX, but no test ran on Linux. CI will run the tests on Linux.
- Not proven with the real CLI. The header is taken from 0.20.0's source (`CODE_SNIPPET_WITH_RELEASE_TEMPLATE`). If the real CLI writes anything else (for example the header without a release, or a different comment strip), the upload is refused and logged as "not used", and the site ships unchanged. The first production build's log shows which.
- The zombie rule has no test: macOS has no `/proc`, and making an unreaped zombie needs a non-reaping parent. On Linux CI, test (d) runs through the `/proc` path and fails if a running child that ignores SIGTERM is missed.
- A process that leaves its group (setsid) is not stopped. It can write only the temporary copy, which has already been read.
- A dry run, or a run that deletes maps without uploading them, would ship chunk ids with no maps in PostHog. The chunks are still whole; only their stacks stay minified.

## Next
- After the first production build with the key: read its "source maps:" line, and check in PostHog that the release has the maps.
- Urgent release before this merges: the owner removes `POSTHOG_PERSONAL_API_KEY` from Vercel Production, then runs a fresh production build (not a promoted old build).

What was missing from the task prompt? Whether the CLI may be bypassed (call the binary directly instead of its Node wrapper); kept the wrapper and made the content check the proof.

PR: (added by the orchestrator)
