# chore/1045-desk-languages: one list of desk languages, and translate-copy for the desk

Issue #1045, PR 1 of 2. Russian is not added here.

## Built

- `lib/desk-languages.ts`: the one list. `DESK_LANGUAGES` (`["en", "pt-BR", "fr"]`), `DeskLanguage`, `DESK_LANGUAGE_NAMES` (short code, own name, flag, the English name a model is told), `isDeskLanguage`, `deskLanguageOr`, `baseTag`, `perDeskLanguage` and `DESK_LANGUAGES_SQL` (the body of the schema's `in (…)` checks). It imports nothing, so `lib/ai`, `lib/analytics`, the schema and client components can read it.
- Hard-coded lists replaced by the list (each caller passes only what differs):
  - `lib/private/dictionary.ts`: `WORKSPACE_LANGUAGES`/`WorkspaceLanguage` are now the list; the Accept-Language base map and `isWorkspaceLanguage` are derived from it.
  - `lib/private/raid-prep.ts` `MessageLanguage`, `lib/private/thanks-post.ts` `PostLanguage`, `lib/analytics/events.ts` `AnalyticsLanguage`: now `DeskLanguage`.
  - `lib/copy-shield.ts` `SHIELD_LANGUAGES`/`ShieldLanguage`, `lib/schema-push.ts` `PUSH_LANGUAGES`, `lib/private/theft-warning.ts` `WARNING_LANGUAGES`: removed; `lib/ai/notice-writing.ts` `WRITING_LANGUAGES` and `lib/private/notice-rules.ts` `NOTICE_LANGUAGES` are now the list.
  - Language names written five times: `app/(private)/_ui/languages.ts` (`LANGUAGE_CHOICES`), `RaidPrepSettings.tsx` and `PostCatalog.tsx` (their own `LANGUAGES`), `TheftAttackerTools.tsx` (`LANGUAGE_NAME`), `lib/private/translate-message.ts` (`HEADING`, `NAME`); the English names twice: `lib/ai/notice-writing.ts` and `lib/ai/thanks-writing.ts` (`NAME`); the short codes again in `lib/private/desk-activity-words.ts` (`CODE`). All read `DESK_LANGUAGE_NAMES` now.
  - Objects built language by language: `ShareThanks.tsx` `template`, `start-here-draft.ts` `textsOf`, `theft-warning.ts` `theftWarnings`, `lib/private/notices.ts` `VALID` (one validator per language): now `perDeskLanguage`.
  - Checks against a fixed set: `RaidPrepHead.tsx` `officersMessage`, `lib/shield-post.ts`, `lib/private/post-callouts.ts`, and the two copies of `languageOf` in `join-requests.ts` and `catalog-posts.ts`: now `deskLanguageOr` (one helper instead of four copies). `lib/private/ready-message.ts` `messageLanguage` (game language code to desk language) loops over the list.
  - `lib/private/translate-message.ts`: the Discord custom_id regexes listed the letters `epf`; they are built from `CODE` now.
  - `lib/private/time-zones.ts` `NAME_LANGUAGES` (country names searched): the list.
  - `lib/patch-notes.ts` `DeskWords` interface: `Record<DeskLanguage, string>`.
  - Database checks in `lib/schema-push.ts`, `schema-shield.ts`, `schema-discord.ts`, `schema-feedback.ts`, `schema-notices.ts` (6 constraints): built from `DESK_LANGUAGES_SQL`. The SQL is the same, so no migration (`check-drift` green).
  - `PREP_MESSAGE` and `READY_MESSAGE` now `satisfies Record<DeskLanguage, object>`, `TRANSLATED_TERMS` (`lib/ai/glossary.ts`) is typed by the list, so a new language without their words fails `tsc`.
  - Tests and e2e that loop over "every language" read the list: `InsightsKvkMap.test.ts`, `KvkMapScene.test.ts`, `kvk-map-labels.test.ts`, `settings-save.test.ts`, `kvk-map-live.test.ts`, `desk-activity.test.ts`, `e2e/isolation.spec.ts` (2 loops). `app/(private)/_ui/languages.test.ts` is deleted: it compared two lists that are now one.
- `scripts/i18n-check.ts` checks two sets: `public` (as before, same output) and `desk` (English `WORKSPACE_DICTIONARIES.en`, every other language of the list). Desk stamps: `lib/private/stamps/<tag>.json`, created here for pt-BR and fr (3,168 keys each). `--todo` now returns `{ "public": {…}, "desk": {…} }`; a desk key also carries `files`, the dictionary files that name it. `--stamp` stamps both sets.
- `translate-copy` skill and `translator` agent extended to the `desk` set (where a desk key lives, which glossary section wins, the terms the desk tests hold, plural keys). `lib/i18n/glossary/pt-BR.md` and `fr.md` get a "Desk words" section (6 rows each, from the desk dictionaries and `lib/private/dictionary.test.ts`).
- `lib/private/dictionary.test.ts`: the key test loops over `WORKSPACE_LANGUAGES` (a listed language with no dictionary fails); the per-language term maps are typed `Record<WorkspaceLanguage, RegExp>`, so a new language without its terms fails `tsc`; the date-sentence test covers every non-English language.

## Decisions

- **Where the list lives:** `lib/desk-languages.ts`, outside `lib/private`, because `lib/schema-push.ts`, `lib/copy-shield.ts`, `lib/analytics/events.ts` and `lib/ai` may not import `lib/private`.
- **Two fence changes** (D71 amendment 2026-11-30, in this PR): `lib/ai` may import `lib/desk-languages.ts` (tags and names, no data); `scripts/i18n-check.ts` may import `lib/private/dictionary.ts` and nothing else of it. Both are ESLint zones; docs/ARCHITECTURE.md lists them.
- **Stamping the desk:** the desk dictionaries are typed TS objects split per area, with some languages in `.<tag>.ts` siblings. The smallest change: stamp the assembled `WORKSPACE_DICTIONARIES` (flat keys), not the files, and give the translator the files that name each key. No dictionary file was moved or reshaped. A new language keeps all its words in one flat `lib/private/dictionary.<tag>.ts` (no area split), which is what the translator agent is told.
- **Missing keys fail twice:** `tsc` (each dictionary is `Record<WorkspaceKey, string>`) and `scripts/i18n-check.ts` (`missing`). The script is what lists the work for the skill.
- **Kept names:** `WORKSPACE_LANGUAGES`, `WorkspaceLanguage`, `WRITING_LANGUAGES`, `NOTICE_LANGUAGES` and the type aliases stay as names of the list (104 files use `WorkspaceLanguage`), so the diff stays small.

## Deviations

- Per-language words outside the dictionaries (Raid Shield post, push texts, thanks post, theft warning, ready messages, Raid prep messages, AI voices and glossary terms, Discord language markers, CSV separators, patch notes) are not in the stamp flow. They stay typed by the list, so `tsc` lists them when a language is added (step 3 below); they are translated by hand or by a translator run in PR 2.
- The AI prompts' prose still names "English, Brazilian Portuguese and French" (`TRANSLATE_SYSTEM`, the weekday rule and example in `TRANSLATE_RULES`, the `TRANSLATED_TERMS` line in `lib/ai/notice-writing.ts`). Rewriting them would change today's prompts byte for byte, which the task ruled out. PR 2 has to extend them.

## Verified

- `pnpm tsc --noEmit`: clean.
- `pnpm vitest related --run` on the 47 changed source files: 519 files passed, 5 skipped (as before), 3,522 tests passed.
- `tsx scripts/i18n-check.ts`: `i18n: 17 languages up to date with English`, `i18n desk: 2 languages up to date with English`, exit 0. The public stamps did not change after `--stamp` (git shows no diff in `lib/i18n/*.stamps.json`).
- Deliberate break 1: `"home.title": "Home"` → `"Home page"` in `lib/private/dictionary.ts`: the check exits 1 with `i18n desk pt-BR: stale home.title`, `i18n desk fr: stale home.title`, and `--todo` lists `home.title` under `desk` with its `files`. Restored.
- Deliberate break 2: `"ru"` added to `DESK_LANGUAGES` and `DESK_LANGUAGE_NAMES`: `tsc` reports 23 places (listed in step 3 below), and the check reports `i18n desk ru: missing …` for all 3,168 keys and exits 1. Restored; the file's hash matched.
- `check-drift` is part of `pnpm check`: the schema checks built from the list produce no migration.
- `pnpm check` on the commit: exit 0 (prettier, eslint, tsc, vitest 519 files passed and 5 skipped, 3,522 tests; check-drift "No schema changes"; i18n public 17 and desk 2 languages up to date).

## Open issues

- `lib/app-commands.ts` keeps Discord's own `name_localizations` (`"pt-BR"`, `fr`) for the join command. They are Discord locale codes, not the desk list; adding `ru` there is a separate, optional line.
- `lib/date-words.ts` `JOINS` (`" às "`, `" à "`) is shared with the public pages and keyed by any language; a desk language without a join word reads `day, time`.

## Next

- PR 2 (Russian): follow "How to add a desk language" below, then the issue's checks (360 px screenshots, wrap not overflow).
- Follow-up: decide whether the desk's What's new falls back to English for a new language, or every past officer note in `lib/patch-notes.ts` gets the new language (today the type asks for every language).

## How to add a desk language

Example `ru`; the same for any tag.

1. `lib/desk-languages.ts`: add `"ru"` to `DESK_LANGUAGES` and its row to `DESK_LANGUAGE_NAMES` (`{ short: "RU", name: "Русский", flag: "🇷🇺", english: "Russian" }`). The switch, the pickers, the cookie and setting validation (zod enums), Accept-Language (`ru-RU` → `ru`), the game-language match of the ready and Raid prep messages, the theft warning's tabs, the Discord Translate picker and buttons, push, analytics and the tests' loops follow from this line.
2. `lib/private/dictionary.ru.ts`: `export const ru: WorkspaceDictionary = {};`, and in `lib/private/dictionary.ts` import it and add `ru` to `WORKSPACE_DICTIONARIES`. Create the "Desk words" section of `lib/i18n/glossary/ru.md` (the file exists for the public pages).
3. Run `pnpm tsc --noEmit`. With step 1 alone it lists these 23 places, each one language's words: the dictionary (`dictionary.ts`), `PREP_MESSAGE` (`dictionary.raidprep.ts`), `READY_MESSAGE` (`dictionary.ready.ts`), `ready-message.ts`, `SHIELD_POST` (`lib/copy-shield.ts`), `PUSH_WORDS` (`lib/copy-push.ts`), `thanks-post.ts` `WORDS`, `theft-warning.ts` `TEXT`, `translate-message.ts` (`MARKERS`, `LETTERS`, `CODE`: pick a free letter), `lib/ai/notice-writing.ts` `VOICE`, `lib/ai/thanks-writing.ts` `DEEDS`, `lib/ai/glossary.ts` `TRANSLATED_TERMS`, `workspace-export.ts` `CSV_SEPARATOR`, `whats-new.ts` (patch notes, see Next), `dictionary.test.ts` (the daily-update and server-time terms), and the fixtures of `board.test.ts` and `thanks.test.ts`. Fill each.
4. Run the translate-copy skill: `pnpm -s i18n:todo` lists every desk key as missing for `ru`; dispatch translators in parts (one area's files per part), then `pnpm -s i18n:stamp`.
5. The database: `pnpm db:generate` makes the migration that widens the 6 language checks (`check-drift` fails until it exists).
6. Extend the AI prompts' prose (Deviations) and, if wanted, `lib/app-commands.ts`'s Discord localizations.
7. `pnpm check`, then screenshots at 360 px.

Note 2026-11-30 (PR 2, Russian): step 3 also needs `board.lang.<tag>`, `followup.lang.<tag>` and `roll.prep.lang.<tag>` in every language (tsc names them once the dictionary is complete), and What's new now falls back to English, so `lib/patch-notes.ts` needs nothing.

## Docs corrected (Docs stay true)

- `docs/ARCHITECTURE.md`: the `lib/ai` rule and the `lib/private` fence's exceptions.
- `docs/decisions/D71-a-private-workspace-per-alliance.md`: dated amendment 2026-11-30.
- `CONTRIBUTING.md`: Translations and the `i18n-check` row cover the desk.
- `docs/GLOSSARY.md`: "workspace" names the list instead of en/pt-BR/fr.
- Comments that named the three tags: `lib/schema.ts`, the desk-language route, `lib/private/desk-language.ts`, `dictionary.ready.ts`, `theft-warning.ts`, `time-zones.ts`, `lib/patch-notes.ts`, `lib/ai/notice-writing.ts`, `lib/ai/thanks-writing.ts`.

What was missing from the task prompt? Whether the per-language words outside the dictionaries (push, Raid Shield post, AI prompts, patch notes) belong in the stamp flow; I kept them typed by the list and out of the stamps.

PR: (added by the orchestrator)
