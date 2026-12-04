# perf/953-me-dictionary — Me sends only the words its link controls use (issue 953)

## Built
- `app/(private)/_ui/me-link-words.ts`: the keys "This is me" (`Me` in `ThisIsMe.tsx`) reads, plus the keys `MeLink.tsx` adds; `ThisIsMeWords`, `MeLinkWords` and `meLinkWords(t)`. This follows the pattern of `account-words.ts`.
- `MeLink` takes `t: MeLinkWords`; `Me` takes `t: ThisIsMeWords`. ProfileSheet still passes its whole `t` to `Me`. That type-checks, because the whole dictionary has every key `Me` needs.
- `board/me/page.tsx`: all four `MeLink`s go through one `OwnLink` that passes `meLinkWords(t)`. Spreading `{...link}` straight into `MeLink` would still type-check and would send the whole dictionary again, because a spread skips TypeScript's excess-property check.
- Tests: `me-link-words.test.ts` (3 tests); one line in `e2e/board.spec.ts`'s Me test: the page holds no "Alliance settings".

## Decisions
- The keys live in a plain `.ts` module, not in the `"use client"` files: the server page has to call `meLinkWords`, and a value imported from a client module is a client reference on the server.
- The test "a missing key can't silently render empty" renders `MeLink` in each state (pick with suggestions, pick with none, pending, linked) twice: once with `meLinkWords(t)` and once with the whole dictionary. The two outputs must be identical. A key the component reads but the list leaves out renders empty and breaks the match. A second test checks that every picked word is non-empty in every workspace language.

## Deviations
- None.

## Verified
Measured with a temporary Playwright spec, deleted afterwards and never committed. It signs in as the seeded member of workspace a and reads the response bodies (HTML, and the RSC answer with `RSC: 1`).

| page | HTML before | HTML after | RSC before | RSC after | officer words before → after |
|---|---|---|---|---|---|
| /w/a/board/me | 449,499 B | 221,251 B (−51%) | 371,813 B | 157,564 B (−58%) | "Alliance settings", "Your settings", "Tracker key" → none |
| /w/a/board | 236,857 B | 236,957 B | 196,077 B | 196,077 B | none → none |

- Deliberate breaks, each on the unit test, then the file was restored:
  1. "profile.me.confirm" dropped from the list: the render-equality test failed, and so did the no-officer-word test, which checks that this word is present.
  2. `meLinkWords` returning the whole `t`: the no-officer-word test failed.
  - Page level: the "before" build is the break for the new e2e line. Its HTML held "Alliance settings", so the line would have failed.
- `pnpm vitest related --run <changed files>`: exit 0, 6 files, 23 tests.
- e2e `board`, `self-report` and `isolation` specs (phone and wide): exit 0, 46 passed, 1 skipped. The skip is by design: self-report runs on phone only.
- `pnpm check` on d031ec24: exit 0 (prettier, eslint, tsc, vitest, drift, i18n).

## Open issues
- The members' board (`/w/[slug]/board`) carries no officer word. It needs no change.
- Desk pages: about 35 client components in `app/(private)/_ui` still take the whole `WorkspaceDictionary`. Examples: ProfileSheet, BrandingCard, GlossaryCard, RequestForm, the Notice* editors, the Discord* cards, LanguageTabs and SaveRow. These are officer-only pages, so this is a size cost and not an exposure. Fixing it is a separate change for each component, not the same small change, so this PR leaves them as they are.

## Next
- Follow-up: trim the desk's client components to their own words, starting with the largest pages. Measure each page's RSC size the same way.

What was missing from the task prompt? Nothing needed. The issue does not say which pages count as "the same pattern"; the members' board and the Me page were the ones checked by measurement.

PR: (added by the orchestrator)
