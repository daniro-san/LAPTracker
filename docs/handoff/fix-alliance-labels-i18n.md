# fix/alliance-labels-i18n — Quest points, Help coins and Tech donated in every language (#1157)

## Built

- The public alliance page's member chips and sort chips (`alliancePage.active`, `coins`, `tech`) and the read line above the list (`alliancePage.read`) are translated in de, ru, ko, th and pt-BR (all four keys) and pl (`active`, `coins`, `read`). Before, these values were the English text copied unchanged.
- One glossary row per new term in `lib/i18n/glossary/{de,ko,pl,pt-BR,ru,th}.md`, at the end of the public table, padded to the table's existing column widths, so no table was re-padded.

| Lang  | Quest points     | Help coins      | Tech donated      |
| ----- | ---------------- | --------------- | ----------------- |
| de    | Questpunkte      | Hilfe-Münzen    | Technik gespendet |
| ru    | Очки заданий     | Монеты помощи   | Вклад технологий  |
| ko    | 퀘스트 포인트    | 도움 코인       | 기술 기부         |
| th    | แต้มเควส         | เหรียญช่วยเหลือ | เทคที่บริจาค      |
| pl    | Punkty zadań     | Monety pomocy   | Tech przekazany (kept) |
| pt-BR | Pontos de missão | Moedas de ajuda | Tecnologia doada  |

## Decisions

- These three are not game terms under D52: D52 covers Might, Kills, Members and Level only, and no glossary marks these three as kept in English. Ten languages (es, fr, it, ja, nl, sv, tr, uk, vi, zh-CN) already had them translated. So every language that still carried the English got its own words.
- id keeps "Koin Help" and "Tech didonasikan": the id glossary already uses the gamer loanword style ("Poin quest"), and the read line says "koin Alliance Help". Left as is.
- pt-BR follows the desk's existing words ("pontos de missão", "moedas de Ajuda da Aliança", "tecnologia doada"). ru's read line reuses the glossary's "монеты Помощи альянса".

## Deviations

- The English did not change, so `pnpm i18n:todo` listed nothing; the translators got the stale keys by hand in the skill's JSON shape. `pnpm i18n:stamp` changed no stamp (the English hash is the same).
- Translator fixes after the spot-check: Thai's trailing full stop removed (Thai takes none); pt-BR's abbreviated chips ("Pts. missões", "Moedas Ajuda") replaced with full phrases like es and fr; the pt-BR and ru rows moved from "Desk words" to the public table.
- The optional KvK date on the "This KvK" line was not done: it is not one line. The issue's shape ("This KvK · Sat 28 Nov") changes the `thisKvk*` copy in 17 languages; appending the date after the gain breaks the test that the line has no "·" when no side or server is set.

## Verified

- `pnpm vitest related --run` on the six dictionaries: 31 files, 333 tests passed.
- `pnpm check` (through orchestrator-tools/heavy.sh) on ab9328b6: exit 0; 559 test files passed, 5 skipped; 3,817 tests passed, 27 skipped; "i18n: 17 languages up to date with English".

## Open issues

- None.

## Next

- Follow-up: the KvK date on the "This KvK" line (#1157, optional part): one copy change in `alliancePage.thisKvk*` plus translations, and the ThisKvk test's "·" assertion.

What was missing from the task prompt? Nothing; it did not say that `i18n:todo` lists nothing when only the translation is wrong.

PR: (added by the orchestrator)
