# fix-defensive-kills-copy

## Built
- English copy now states the rule: kills count every enemy troop a player's troops kill, attacking, defending or reinforcing. A member who is hit can gain kills while offline.
- `lib/copy-war.ts`: `foughtHelp`, `foughtSoFarHelp`, `carriedHelp` and the comment above `carriedHelp`.
- `lib/private/dictionary.insights-debrief.ts` (`debrief.thanks.support`) and `lib/private/dictionary.posts.ts` (`posts.kvk.support`): EN, PT-BR and FR by hand.
- 17 public languages re-translated for the three `ledger.*` keys with the translate-copy flow, then stamped.
- Translator glossary rows in `lib/i18n/glossary/*.md` that said support players or defenders "gain no kills" now say kills count defending too.
- D83 and D159: dated 2026-11-28 amendments quoting the owner's confirmation. Earlier text is unchanged.
- `lib/private/catalog-posts-kvk.test.ts`: the pinned closing line follows the new string.

## Decisions
- The closing thanks line no longer says "defenders and support players gain no kills". New line: "Kills come from defending and reinforcing too, so everyone counts. Well done, all of you!"
- `docs/GLOSSARY.md` defines kills as "sum of the roster's member kills" and states no wrong rule, so it is unchanged.
- `lib/patch-notes.ts` (released notes, "thanks defenders and support") is history and is unchanged. It does not claim they gain no kills.

## Deviations
- Translators were given their keys through a scratch JSON file instead of the JSON pasted in the prompt.
- Prettier re-aligned some glossary tables and dictionary lines.

## Verified
- `pnpm vitest related --run` on the changed files, then `pnpm check`: see the PR description for results.
- `pnpm -s i18n:stamp` stamped 17 languages.

## Open issues
- Some translators coined a word for "reinforcing" that has no glossary row: es reforzar, tr takviye, vi tiếp viện, id memperkuat. A native check is worth doing.
- The roles `ledger.foughtHelp` / `carriedHelp` still use the label names "Support player" and "Defender" in glossary rows, although the English no longer uses the terms.
- Other code that assumes only attackers gain kills (for example the Saturday map or turnout logic) was not reviewed; this change is copy only.

## Next
- Follow-up: have a native speaker check "reinforcing" in es, tr, vi and id.
- Follow-up: check the compute and query docs for any wording that treats a member with no attacks as having no kills.

What was missing from the task prompt? Nothing; the three starting strings and the owner's example were enough.

PR: (added by the orchestrator)
