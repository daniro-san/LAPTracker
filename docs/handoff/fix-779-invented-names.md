# fix/779-invented-names: invented names in place of the real player names left after #617

Issue #779. Owner decision of 2026-11-30 on the issue: the invented-names rule also covers the recorded API fixtures.

## Built

- **Recorded fixtures.** `neutraliseFixture` (`scripts/neutralise-fixture.ts`) now also replaces every player name: `nick_name`, `nick`, `leader_name`, and `name` in the ranks board's player rows (`"alliance": false`). The new `inventedName(name, id)` swaps each letter and digit for one of the same case and script (Latin, Cyrillic, Hiragana, Katakana, Thai, CJK, Hangul), chosen from the player id and the position. Decoration, punctuation, accents on Latin letters and fillers are kept. The script ran in place on all 66 recorded JSON files under `fixtures/` (not `fixtures/screenshots/`). 35 files changed; 1,966 distinct names (2,951 `nick_name`, 194 `nick`, 31 `leader_name`, 400 ranks rows).
- **Other files.** 31 distinct real names in 4 code and test files under `app/(private)`, 6 under `lib/private`, D97 and 18 old handoffs. Names that #617 had already swapped in `fixtures/screenshots/` get #617's invented name, recovered from that commit's diff. Names that only appear in the recorded fixtures get the fixture's invented name. Search queries in tests follow their name (`"vins"` became `"pino"` for `Pińo`). Where a real attacker came with an untracked alliance's tag, the tag follows #617 too.
- **Records.** Each touched record keeps its text apart from the name strings. Each of the 18 handoffs ends with a dated note, and D97 has a dated amendment: names were replaced for privacy (#779). D76 has an amendment that records the owner's decision and the new neutraliser step.
- **Guard.** `scripts/neutralise-fixture.test.ts` has a new test: every recorded JSON fixture must already be neutralised, so `neutraliseFixture(text) === text`. A body that did not go through the neutraliser fails it, real names or private values alone included. A second new test covers the name step (same shape, keyed by id, alliance names untouched, idempotent). No list of real names is committed; the guard needs none, because the invented name depends only on the id.

## Decisions

- The invented name is keyed by the player id, not by the real name, so it reveals nothing about the real name and a check can recompute it. No player id has two real names mapped to one invented name in a way tests notice: among the fixtures, 0 real names belong to more than one id, 6 ids had two names (renamed between recordings) and keep two invented names, and the 1,966 invented names are all distinct.
- The function is shape-preserving (same length in code points, case, script, digits, decoration), so parsers and tests see the same kinds of names as before. Byte length is often unchanged too (ranks.json: 127,405 bytes before and after).
- Alliance names, tags and free text (`bulletin`, `declaration`) are kept: they are alliance data, public on the ranks board and in `config/alliances.ts`. The 44 free texts were checked: none holds a player name.
- The ranks board fixture (`fixtures/ranks-*`) is included although the issue names `v1-*` and `probe-*` only: its four player boards hold 400 real player names, and the rule is "invented names everywhere".
- The guard extends the existing fixture check (the neutraliser and its test) instead of adding a new one. The record-fixture skill now names that test in its "Check before keeping" step.

## Deviations

- **"The same real name always becomes the same invented name"** holds within the recorded fixtures and within the other files, but not across the two: 12 real names that #617 had already swapped (its invented names are in `fixtures/screenshots/`) also appear in the recorded fixtures, where they now have an id-based name. Keeping #617's names in tests and docs keeps the shapes those tests check (accents, joiners, Hangul filler). No test reads a name across the two sets.

## Verified

- Structural diff of all 66 recorded JSON files against HEAD: same keys in the same order, same array lengths, only the four name paths changed, each string the same length. A second run of the neutraliser changes nothing.
- A private scan (word boundaries) of every tracked file for the 1,966 fixture names and the names #617 removed: what is left is alliance tags (`PSY`, `TmS`, `VNC`, `RPD`), the Portuguese word "Nossos", and "Galen Thorne" (see Open issues).
- Deliberate break: one fixture `nick_name` set back to a raw value. The guard test failed and named the file. The file was restored and its SHA-256 matched.
- `pnpm vitest related --run` on the 11 changed code and test files: 119 files, 707 tests passed.
- `pnpm check` on commit 8d27c4b6: exit 0 (3,567 tests passed, 27 skipped).
- Full e2e suite (`pnpm test:e2e`, phone and wide) on commit 8d27c4b6: exit 0, 146 passed, 11 skipped.

## Open issues

- **Git history still holds every real name**, in the fixtures and in the files changed here. Purging it means rewriting history and force-pushing `dev` and `main`. Only the owner can decide that; it was not done.
- "Galen Thorne" (`e2e/fixtures/seed-people.ts`, `.specs/features/585-one-worklist/checks.md`, `docs/handoff/feat-585-needs-help.md`) shares a surname-like word with a real player's joined name. It is a plain invented name and was kept. `lib/private/me-parts.test.ts` had two names built as `<word>•Thorne`, copying the real name's shape, and those now use #617's `Fearne`.
- Names not in the fixtures and not removed by #617 (officers' Discord names, players named only in chat) cannot be found by a scan. None was seen in the 617 handoff's file list.

## Next

- Follow-up: the owner decides whether to rewrite git history (#779's last paragraph).

What was missing from the task prompt? Whether `fixtures/ranks-*` falls under the owner's decision. I included it.

PR: (added by the orchestrator)
