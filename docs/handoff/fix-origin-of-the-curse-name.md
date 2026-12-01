# fix: Origin of the Curse

## Built
- The event the repo called "Origin of Chaos" is now "Origin of the Curse" everywhere a person reads it, as the owner asked on 2026-12-01.
- `lib/schedule.ts`: generated name `Origin of the Curse YYYY-MM-DD`.
- `lib/copy.ts` and `lib/i18n/*.ts` (all 17 languages): `eventIndex.originOfChaos` is "Origin of the Curse" in English in every language, like other game names.
- Desk dictionaries (`lib/private/dictionary.posts.ts`, `dictionary.insights-debrief.ts`, `dictionary.ru.ts`: EN, PT-BR, FR, RU) and `lib/copy-admin-kvk.ts` (/admin).
- Code comments, test strings and fixtures that used the old name; `README.md`, `docs/GLOSSARY.md`.
- `docs/decisions/D160-event-windows.md`: dated amendment 2026-12-01 saying the game's name is "Origin of the Curse".
- Translate-copy: `pnpm i18n:todo` listed 17 public keys and 3 desk keys per language (fr, pt-BR, ru). In each, the translation already held the new English name (replaced in place), so no translator ran. `pnpm i18n:stamp` stamped them; `i18n:todo` now prints `{}`.

## Decisions
- Internal identifiers stay: `ORIGIN_OF_CHAOS`, the `originOfChaos` / `ooc` copy keys, `chaos.test-helpers.ts`, `isKvkDay` wording and test names. Renaming them touches stamps and many files for no visible gain.
- `GENERATED_NAME` in `lib/schedule.ts` and `isKvkEvent` in `lib/calendar-time.ts` match both the old and the new name. Rows stored with the old name (such as id 9) stay recognised until they are renamed.
- `docs/DESIGN.md` has no mention of the event, so it is unchanged.

## Deviations
- Past patch notes in `lib/patch-notes.ts` still say "Origin of Chaos" (records). No new patch-note entry was added; the owner's to-do in the first entry (line 51) is a past item and is unchanged.
- `lib/private/kvk-map.test.ts` keeps `"Origin of chaos 11-07"`, the real stored name of the first event, as test input for the old-name case.
- docs/decisions bodies other than the D160 amendment, docs/handoff files and docs/screenshots (images) are records and were not rewritten.

## Verified
- `pnpm vitest related --run` on 7 changed source files: 372 files passed, 3 skipped (2699 tests). `pnpm check` through heavy.sh on the final tree: exit 0 (prettier, eslint, tsc, vitest, drift, i18n).

## Open issues
- The production database has an event row named "Origin of chaos 11-07" (id 9). No data was changed. The orchestrator should rename that row to "Origin of the Curse 11-07" (the old name is still handled by the code until then). Rows already created for 2026-12-05 under the old name, if any, need the same.

## Next
- Add a plain patch-note entry about the rename in the next release's /admin/changes.
- Optional: rename the internal identifiers (`ORIGIN_OF_CHAOS`, `originOfChaos`, `ooc`) once no stamp churn matters.

What was missing from the task prompt? Nothing material.

PR: (added by the orchestrator)
