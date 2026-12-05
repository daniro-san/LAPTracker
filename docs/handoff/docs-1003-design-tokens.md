# DESIGN.md: one source for the design tokens (#1003)

## Built

- `lib/brand/tokens.css` is the one source of token values. Nothing generated or checked `tokens.css` from DESIGN.md's front matter. `lib/brand/palette.ts` already reads `tokens.css`. So the code stays the source, and DESIGN.md points to it.
- In `docs/DESIGN.md`:
  - The YAML front matter's `colors`, `typography`, `rounded`, `spacing`, `layout` and `components` blocks are gone. It keeps `version`, `name` and `description`, and adds `tokens: lib/brand/tokens.css`. A short paragraph under it says where the values live:
    - `tokens.css`, through Tailwind's `@theme`;
    - `palette.ts`, for code that cannot read CSS;
    - `/brand`.
  - All `{colors.x}`, `{typography.x}`, `{spacing.x}` and `{rounded.x}` references now name the tokens: `--paper`, `display-md`, `--space-md`, `--rounded-xs`. Every hex value is gone from Colors, Rarity, Star, the yarn contrast history and the header bullet. The type and shape tables keep each step's face and use, but not its size.
  - Each Components, Layout components and Workspace components entry is cut down to what the piece is for, where it lives, and the rules a caller keeps: when to use it, accessibility and mobile. The look is left to the component and `/brand`. The file went from 120,516 to 69,975 bytes.
  - Layout system: master-detail, tables, desk navigation and charts are cut down to their rules. The "Measured before and after" history bullet is removed. It is not cited anywhere, and the numbers are in `docs/handoff/11ap-layout-system.md`.
- `lib/brand/tokens.test.ts` has one new test: DESIGN.md holds no colour value (`#rrggbb` or `rgb(` with a number). DESIGN.md's Enforcement section says so.

## Decisions

- Every component name and section that code or harness files cite still exists. I checked the 49 quoted DESIGN.md anchors found by `git grep`. The only one missing, "Drawing style", was already missing on origin/dev (see Open issues). These sections are unchanged in content, apart from token names:
  - Who uses this;
  - Language-light rules;
  - Navigation and hierarchy;
  - Ornament budget;
  - Voice;
  - Do's and Don'ts;
  - Validation;
  - Enforcement.
- The drift check covers colours only. Sizes and spacing in rules ("44 px", "16 px margin") are rules, not tokens, so they stay as written.

## Deviations

- None.

## Verified

- DESIGN.md's old front matter and prose against `tokens.css`: every colour (light and dark), type size, line height, spacing step, radius, layout width and the shadow matched. No colour disagreement.
- The drift test, proven with one deliberate break. I appended `- **Paper** (#efe6d3)` to DESIGN.md, and the test failed with `docs/DESIGN.md:350`. I then removed the line, and the sha1 matched the earlier one.
- `tokens.css` changes only in its header comment. With comments stripped, it is byte-identical to origin/dev (sha1 `8f2985ff…` both).
- Screenshots of `/brand` at 360 px, light and dark, before (origin/dev `tokens.css`) and after. `/brand` shows every token and component. Pixel rows were compared after PNG decoding:
  - light: 0 of 17,677 rows differ;
  - dark: the images are identical.
  - Files are in `/Users/danilordasilva/orca/workspaces/LAPTracker/wt/_shots/tokens1003/`.
  - `brand-360-light-after-coldstart.png` is the first shot after the server started. It differs in 53 rows from a second shot of the same code, so it is noise and not evidence.
- One design-persona review of the diff:
  - It found no false statement against the code.
  - It confirmed that `.claude/agents/translator.md` still finds `## Voice`, unchanged, and that `.claude/skills/hand-drawn-svg/SKILL.md` still finds "Ornament budget".
  - It listed eight rules the trim had dropped (stat-card failed After, server-pulse 3:1 and bar meanings, header short wordmark, primary button solid face, "Last update failed", Mark pair height, four tabs wrapping, two file paths). All eight are restored.
- `pnpm vitest related --run lib/brand/tokens.test.ts lib/brand/tokens.css docs/DESIGN.md` (through `heavy.sh`): exit 0, 2 of 2 passed.
- `pnpm check` (through `heavy.sh`): exit 1.
  - Prettier, ESLint and tsc passed.
  - Vitest: 4,074 passed, 3 failed, all in `lib/late-run-limit.test.ts` ("a retry or a forced run in an event with several windows").
  - The same 3 fail on a clean origin/dev (06afa2c8) worktree, so the failure was already there and has nothing to do with this change.
  - Because vitest failed, the chain stopped. I ran its last two steps directly: `scripts/check-drift.ts` exit 0, `scripts/i18n-check.ts` exit 0.

## Docs corrected (Docs stay true)

- `docs/IMPLEMENTATION_PLAN.md` § 5b: "tokens with roles, two typefaces" now reads "token roles (values only in `lib/brand/tokens.css`), three typefaces".
- `.claude/skills/hand-drawn-svg/preview.py` docstring: its colours copy `tokens.css`, not DESIGN.md.
- `lib/brand/tokens.css` header comment: it said the tokens came "from docs/DESIGN.md". It now says this file is the source.

## Open issues

- Margins at 640–767 px:
  - DESIGN.md's D122 table gives a 16 px margin up to 767 px. That is what the desk's `AppShell` does.
  - The public pages' `pageMain` (`app/_ui/page-frame.ts`) steps to 24 px at 640.
  - DESIGN.md now states both. Whether the public pages should move to 768 is a design question, left as it is.
- `app/globals.css:505` cites DESIGN.md "Drawing style". That section lives in `docs/brand/DRAWING.md`, and DESIGN.md never had it. Comment-only fix, not made, so CSS stays untouched.
- `.claude/skills/hand-drawn-svg/preview.py` hard-codes paper and plum, light and dark, a copy of `tokens.css` values. It could read `tokens.css` as `palette.ts` does.
- `--sheet-shadow` is also used by `FirstUse`, `AnalyticsConsent`, `SplitMark` and `MoreMenu`, while `bottom-sheet` says "the only shadow". This was already there before this change.

## Next

- Fix `lib/late-run-limit.test.ts`: it fails 3 tests on dev as of 2026-12-05.
- Follow-ups: the margin question above; the `globals.css:505` comment; `preview.py` reading `tokens.css`; the "only shadow" wording against the other users of `--sheet-shadow`.

What was missing from the task prompt? Nothing. The issue's own checklist (keep-list of sections, translator and hand-drawn-svg citations, one design-persona check) filled the rest.

PR: (added by the orchestrator)
