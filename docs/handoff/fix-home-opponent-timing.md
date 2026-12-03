# fix — Home shows the Opponent card only from the day before a KvK until its End (issue 1186)

## Built

- `lib/schedule.ts` `homeOpponentKvk(now, cfg)`: the next KvK (`nextKvk`), from 00:00 ST on the day before it until its End (`afterAt`); null at any other time. An Origin of the Curse week gives null on every day, because its next KvK is a week further on.
- `app/(private)/w/[slug]/page.tsx`: Home asks `homeOpponentKvk` instead of `isKvkDay(today)`, and reads the opponent of that KvK's server day. Before, Home read the opponent of *today's* server day on every day of a non-Origin week. So from Sunday to Friday it showed "No opponent saved yet.", even when an opponent was saved for Saturday.
- `app/(private)/_ui/KvkOpponent.tsx`: a new optional `on` prop. On Home the heading reads "Opponent · KvK {day}", for example "Opponent · KvK Sat, 12 Dec", because the card now shows on two days. The KvK plan page passes no `on` and keeps "Opponent": that page already names its own day.
- Copy `kvkOpp.headOn` in EN, PT-BR, FR (`lib/private/dictionary.kvk-plan.ts`) and RU (`lib/private/dictionary.ru.ts`). RU keeps "KvK" in Latin letters, as the rest of the RU dictionary does.
- Tests:
  - `lib/schedule.test.ts`: 3 tests that cover each day of a KvK week and an Origin of the Curse week.
  - `app/(private)/_ui/AsOfDesk.test.ts`: 1 test for the heading.

## Decisions

A lean panel decided, inline: an officer on a phone, a war lead and an adversarial reviewer.

- **When it shows.** From 00:00 ST on the day before the KvK (Friday, when the opponent is read, #1030) until that KvK's End.
  - War lead: the Friday evening shield check and Saturday's prep are when the opponent matters.
  - Officer: on Sunday to Thursday, "No opponent saved yet." is noise they cannot act on, because only the owner saves an opponent.
  - Adversarial reviewer: tie the window to the schedule (`nextKvk`, `afterAt`), not to weekday names. Then a changed `EVENT_WEEKDAY`, End time or Origin week moves the window with it. After the End, the debrief lead (issue 912) takes over.
- **The rest of the week: nothing.** The panel rejected a quiet line. The Calendar's KvK plan page shows the card at any time, and Home's "today and tomorrow" already lists the KvK. A line about something that is not there yet would add copy to translate for no decision.
- **Inside the window, with no opponent saved: the card still shows "No opponent saved yet."** On the eve this tells the war lead the owner has not saved it yet, so they can ask.
- **The heading names the KvK's day.** On Friday, "Opponent" alone could read as today's opponent.

## Deviations

- None. The issue suggested "from the week's opponent read (Friday) until the KvK's End". That reading is the one built. "Friday" is taken as the server day before the KvK, from 00:00 ST.

## Verified

All checks ran through `orchestrator-tools/heavy.sh`.

- `pnpm vitest related --run` on the 7 changed source files: exit 0, with 2829 tests passed in 385 files.
- `pnpm check`: exit 0, with 3908 tests passed in 564 files. Desk i18n is up to date.
  - The first run exited 1: the PT-BR, FR and RU `kvkOpp.headOn` were not stamped yet. They were stamped with `pnpm i18n:stamp` once all three were written.
- The desk and desk-kvk e2e, phone project only: exit 0, 7 passed.
  - The first attempt did not start: `next build` failed its type check on the new test helper (`exactOptionalPropertyTypes`). The helper was fixed in its own commit.

- Deliberate breaks. Each was restored, and the file hash was checked after each one:
  - window from KvK day instead of the day before: 1 test failed;
  - the card always shown (the old behaviour): 2 tests failed;
  - `nextEvent` instead of `nextKvk`, so an Origin of the Curse counts as a KvK: 1 test failed;
  - the heading never names the day: 1 test failed.
- Screenshots at 360 px are in `wt/_shots/opponent-home/`. They were taken on the e2e seed with invented data:
  - the real date, a Thursday in an Origin of the Curse week: no card;
  - Friday 2026-12-11 (E2E_DATE), before and after an invented opponent (server 9031) is saved.

## Docs corrected (Docs stay true)

- `docs/decisions/D152-…` and `docs/decisions/D155-…`: a dated amendment, 2026-12-03. Their earlier amendments said "Home on KvK day".
- `lib/private/kvk-opponent.ts`: the header comment.
- `lib/patch-notes.ts`: the past entry that says "on Home on KvK day" was left as it is. It is a record of that release.

## Open issues

- The analytics event `ws_opponent_card_viewed` now also fires on Friday views of Home. Its definition in `docs/analytics/tracking-plan.md` does not depend on the day, so it was not changed.

## Next

- Patch note for the next release: "Home shows the Opponent card from the day before a KvK until its End, with the KvK's day in its heading."

What was missing from the task prompt? Whether "Friday" means the whole server day or the time of the Friday check (`QUOTA_CHECK_AT`, 20:00 ST). The whole server day was built.

PR: (added by the orchestrator)
