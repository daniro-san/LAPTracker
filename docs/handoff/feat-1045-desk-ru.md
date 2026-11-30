# feat/1045-desk-ru: the desk and the members' board in Russian

Issue #1045, PR 2 of 2. Cut from `chore/1045-desk-languages` (PR #1048, not merged when this started).

## Built

- `ru` in `DESK_LANGUAGES` and `DESK_LANGUAGE_NAMES` (`RU`, «Русский», 🇷🇺, "Russian").
- `lib/private/dictionary.ru.ts`: all 3,168 desk keys, plus the three new language-name keys. The words came from the translate-copy flow (`pnpm -s i18n:todo`, then 8 `translator` runs for `ru`, about 400 keys each, run in parallel). Each run wrote a JSON file outside the repo; I merged them into the file in `en` order, then stamped the keys (`lib/private/stamps/ru.json`).
- Russian "Desk words" in `lib/i18n/glossary/ru.md` (23 rows). Might, Kills and Members use the game's words (Мощь, Убийства, Участники); other game names stay English, as on the other desk languages.
- Russian for the per-language words outside the dictionary:
  - the Raid Shield post (`lib/copy-shield.ts`) and the notifications (`lib/copy-push.ts`);
  - the thanks post, the theft warning, the ready messages and the Raid prep messages;
  - the AI voice (`notice-writing.ts` `VOICE`), the thanks deeds and the "Alliance Duel" term;
  - Discord Translate's word list, its letter test and the `r` letter in button ids, plus the CSV separator (`;`).
- Three per-language name sets (`board.lang.*`, `followup.lang.*`, `roll.prep.lang.*`) got `.ru` in every language. Two key lists that still named `followup.lang.en|pt-BR|fr` by hand now come from the list: `MESSAGE_KEYS` in `lib/private/card-follow-up.ts` and `FOLLOW_UP_KEYS` in `app/(private)/_ui/follow-up-words.ts`. PR 1 missed them.
- AI prompts (`lib/ai/notice-writing.ts`): four sentences are built from the list now: the translator's opening sentence, the weekday rule, the game-term line, and the example header with its lines. Each language's rule name, weekdays and example line live in one `OTHERS` table. `thanks-writing.ts` says "their equivalents in the other languages".
- What's new falls back to English (the decision in PR 1's review): `DeskWords` is `{ en } & Partial<…>`, and `whatsNew` reads `note.title[language] ?? note.title.en`.
- Migration `drizzle/0100_desk_language_ru.sql` (made by `drizzle-kit generate`): it widens the 6 checks. 0100 was free: origin/dev ends at 0099, and no open PR adds a 0100.
- Russian picks the `.one` plural form for 21, 31, …, so a `.one` line that wrote a literal "1" would print "1" for 21. Five such lines now use `{n}`, in every language: `roll.archived.week.one`, `self.notSent.one`, `drill.title.one`, `drill.set.former.one`, `card.days.allNone.one`. English output does not change. PT-BR and FR also use `.one` for 0, so for 0 they now print "0" instead of "1".
- Tests: Russian in `dictionary.test.ts` (server-time and daily-update terms); one test for the What's new fallback; one for the Russian guess and that Ukrainian is not taken for Russian; the theft warning in Russian, including the count for 21. Tests that listed exactly three languages now expect four: Discord buttons and picker, notice tabs, the thanks draft's requests and cap, and fixtures typed by the list.

## Decisions

- **Desk name:** «Штаб офицеров» (in a sentence, «штаб»). The translator runs used three names; I normalised them to this one, with the case endings (стол → штаб have the same declension).
- **Daily quests:** «ежедневные задания» everywhere (the runs mixed it with «квесты»).
- **Column label:** «Пожертвовано» broke mid-word in the Members list's 48 px column at 360 px. «Вклад» fits on one line; the screen-reader label still says «Пожертвовано за неделю». The text size is unchanged.
- **Theft warning:** Russian uses one sentence with the count for one theft and for many («…о кражах с вашей стороны: {n}.»), because the singular form also covers 21.
- **"Alliance Duel" in Russian:** «Дуэль альянсов», the word the desk dictionary uses. I found no game source for it (D52's rule is for public pages; the prompt needs a value).
- **Translator runs:** 8 parallel runs of the `translator` agent for `ru`, not one, because one Haiku run cannot write 3,168 keys. Each run wrote its own JSON file so they would not edit one file at the same time.

## Deviations

- The runs did not see the "Desk words" section or "The desk set" rules. The agent definition was loaded from the main checkout, which is still on dev without PR 1. I fixed the terms afterwards (Decisions above). After #1048 merges, the next run reads the new rules.

## Verified

- `tsc`, eslint and prettier on the changed files: clean.
- `tsx scripts/i18n-check.ts`: public 17 and desk 3 languages up to date.
- `pnpm vitest related --run` on the changed files: before the last fix, 518 files passed, 1 failed (the thanks cap test, fixed and rerun: 2 passed), 5 skipped; 3,533 tests passed.
- AI prompts: I printed `TRANSLATE_SYSTEM`, `localizeSystem` and `fitSystem` for en, pt-BR and fr before and after. The only changes are additions: Russian in the language list, weekdays, the term line and an example line; the weekday line now joins with a comma before French. Nothing for EN, PT-BR or FR changed meaning.
- Screenshots at 360 px (production build, own Postgres on port 45420, the e2e seed, cookie `lap_ws_lang=ru`, then `en` for comparison). An overflow scan on each page checked whether the page scrolls sideways, whether text runs past the right edge, and whether text is clipped:
  - Home, Members, Roll call, the KvK plan, the notice editor and the members' board: no sideways scroll in RU or EN. The only clipped elements are the screen-reader-only spans, the same count in RU and EN (7, 23, 4).
  - I fixed the Members column label (above) and captured the page again.
  - In the notice editor, four language tabs wrap to a second row. That is wrapping, not overflow.
- `pnpm check` on the commit: exit 0 (vitest 519 files passed and 5 skipped, 3,534 tests; check-drift "No schema changes" with 0100 in place; i18n public 17 and desk 3 up to date).

## Open issues

- Russian copy quality: Haiku wrote most of it, with my term fixes and a spot check of about 35 strings. A native reader should go through the desk once; misses go through the translate-copy flow.
- `lib/app-commands.ts` (Discord's own localisations for the join command) has no `ru`.
- With four languages, an unclear Discord "Translate for everyone" and the thanks writing help each make one more model request (counted by the D134 caps).

## Next

- A native Russian read of the desk; then fix with translate-copy.
- Owner: confirm or replace «Дуэль альянсов» with the game's Russian name.
- Adding another language: the steps in `docs/handoff/chore-1045-desk-languages.md`, "How to add a desk language", plus the three `*.lang.<tag>` keys in every language (steps 2–3 there did not list them).

## Docs corrected (Docs stay true)

- `docs/DESIGN.md`: the workspace header line and the language editor's tabs.
- `docs/decisions/D71-a-private-workspace-per-alliance.md`: dated amendment 2026-11-30 (Russian).

What was missing from the task prompt? Whether Russian copy needs a native review before release; I treated it as a follow-up.

Note 2026-11-30 (after the rebase onto #1049, the A2 map finish): Russian for its 5 new keys (`insights.map.castle.ticks`, `insights.map.zoomHint`, `insights.map.legend.footprint`, `insights.map.legend.castleSquare`, `insights.map.legend.beyond`) and the changed `insights.map.clusters`, from one `ru` translator run; the 8 keys of the removed castle point form deleted from `dictionary.ru.ts` and its stamps. Migration 0100 unchanged.

Note 2026-11-30 (CI e2e of #1051, run 46469182970): two causes, both from Russian. (1) The notices draft route took at most 2 target languages (`.max(2)`), so Translate to PT, FR and RU got a 400 and the editor said the translator did not answer; the limit is now every language but the source, with a route test. (2) `e2e/isolation.spec.ts` loops over the desk languages but `LAST_ONLINE` had three dates; it now has the Russian ones («вс, 29 февр», «пт, 29 февр»), and the leak scan's printed-date pattern also matches «29 февр». Not caused by #1049. Local production build: `pnpm check` exit 0; full e2e exit 0 (144 passed, 11 skipped).

PR: (added by the orchestrator)
