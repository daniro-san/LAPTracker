# feat/922-discord-lookups

Issue #922, phase 0 of D169 (PR #949): the Discord commands `/kills` and `/player`. No model, no text sent to any AI, no upstream call, no new dependency, no migration.

**The commands are off.** No path registers them, and the route refuses them. The kills rule (D173, #929) is final but is not built here. The order is PR C (shared code), PR D (#945, the site), PR E (this work, commands still off) and PR F (turns them on). This branch still uses the old kills rules: see "What PR E must change".

## Built

- **Not live.** `/kills` and `/player` are not in `APP_COMMANDS` or `COMMAND_FEATURE`, so `commandsFor`, `syncCommands` and `pnpm discord:register` leave them out. While `lookupsEnabled()` (`lib/private/lookup-enabled.ts`) is false, the route refuses a command, a completion and an old Post button before it reads or counts anything. It is a value in the code: no environment variable, switch or database row can change it. The two switches (D126) stay in the catalog, so /admin still lists them; they are not on the officers' card. Tests replace that one module. `lookup-off.test.ts` uses the real value.
- **`/kills event from to [alliance]`** (`lib/private/lookup-kills.ts`): the 10 biggest kill gains between two readings of a public event. **`/player name [event]`** (`lib/private/lookup-player.ts`): a player's kills and might at each reading. Figures come from the pages' shared cache entries. `lib/queries/kills-range.ts` and `app/_ui/` are not changed.
- **Who the answer is about.**
  - `/player` always shows the ID.
  - `/kills` shows the ID when another member of the answer, or another player's newest name, reads the same, and when the player has a newer name since ("now Anna").
  - A typed name that belongs, or ever belonged, to more than one player gets a question with each player's newest name, alliance and ID. So does a number that is one player's ID and another's name. "ID 10" always means the ID.
  - When the name list had to leave players out (more than 10,000), a typed name is always asked about.
  - `/player` shows the name and alliance as they were at that event, and the newest name when it is different.
- **Player names** (`lib/queries/player-names.ts`): each player's newest and earlier names, matched in memory. The list is kept under a key made from the public events and their Starts and Ends. After a sample, only that key is read again. `PublicCache.read` has a new `versioned` option for it. Name completion needs two characters; a whole one-character name, or an ID, is found at once.
- **One post for each answer** (`lib/private/lookup-post.ts`, `lib/repo/post-claims.ts`, `discord-lookup-run.ts`).
  - Right before posting, the run claims the private message in `push_marks` with its atomic upsert (`claimPushMark`, D148). The key is an HMAC of the message id under `CRON_SECRET`.
  - A second press, or the same request again, posts nothing and tells the person to check the channel.
  - The claim is given back only after a 4xx other than 408. After a timeout, a 408 or a 5xx, the answer says to check the channel and has no button.
  - The daily tick deletes claims after 2 days. An answer older than 1 day, by its Discord id, is refused, so a deleted claim never allows a second post.
  - The press is answered with a deferred update (type 6), so a late reply cannot overwrite the result.
- **Where people may post.** Text and announcement channels need Send Messages. Public threads (forum posts included), announcement threads and private threads need Send Messages in Threads. A locked thread also needs Manage Threads, as does a thread that Discord does not say is unlocked. Any other place, or one the app cannot identify, is refused.
- **Days and times.** The day is shown when a reading is not on the heading's day. A typed time is accepted when only one day between the first and last reading has it. Otherwise the answer asks for the day and accepts `2026-11-15 12:00`.
- **Why a reading is missing.** "Not read" is used only when the alliance has no row or its read failed. When it was read but the game's data was too old, the answer says so (`lib/queries/stale-readings.ts`, snapshot ids only). A time with no reading says there is none. In `/player` the words are "no reading", as on the page. Members left out: "missing from a reading, or kills unknown in at least one".
- **Direction.** Names and tags are isolated (FSI … PDI), and each line starts with a left-to-right mark. The cleaner removes these marks from names first.
- **The End.** A failed End is not an End: the event says "so far", and the End is not offered. While the End is being read, a press says so, posts nothing and keeps the private answer and its button. Asking for the End then says the same. When the figures cannot be read on a press, the answer and the button also stay.
- **Copy:** `lib/private/dictionary.lookup.ts` in EN, PT-BR and FR. The words the kills rule may change are the first block of each language. `swapLine` in `lib/private/lookup-words.ts` picks the lines that explain a replaced reading.
- **Limits and logs:** 10 lookups a minute per person, presses included. Logs hold codes and numbers only.

## Decisions

- **No migration.** `push_marks` already makes sure something is sent once. Its rows belong to a workspace and are deleted with it. `auth_attempts` was not used because its counts restart. Only rows that start with `lookup-post:` are released or purged.
- **IDs are already public, in links.** Public lists, Kills by time included, link to `/players/<id>`. The pages do not show the ID as visible text; these answers do.
- **Who may ask:** anyone in a server with a workspace (D169, "Players can run"). The owner has not confirmed this reading yet.
- An explicit ID wins over a player whose name reads "ID 10". Completion sends that form, so it has to be exact.
- "Newest" names come from Starts and Ends. A sample can already show a newer name, so "now" appears only when the list's name is from after the later reading.
- Voice, stage and unknown channel types are refused: I could not confirm which permissions posting there needs.

## Deviations

- The claim is taken after the figures are read and right before the post, not when the press arrives. A failed read then never leaves a claim, so a claim is given back only when Discord clearly refuses the post.

## Verified

- **Failing tests first.** Registration: 10 tests failed, one or more on each path: all features on, the script, /admin's button, a default, a workspace switch, an officer's switch, Check, an invite, and one test for a copy, a pause, a resume and the commands' own switches. The route's refusal failed too. For items 2 to 6, 44 tests failed before the fixes, some only because the wording or the ID changed on purpose. All of these pass now, after I fixed mistakes in the tests' own setup and updated the texts that changed on purpose.
- **The review's 12 broken rules, repeated on today's code.** Each change was made alone, the lookup tests were run, and the file was restored. Git showed no difference after the full run.

| Change | Result |
| --- | --- |
| M1: the press ignores the switch and the limit | caught |
| M2: the completion's check never expires | caught |
| M3: no windows note in `/kills` | caught |
| M4: no stale note in `/player` | caught |
| M5: no line on where kills come from in `/player` | caught |
| M6: no "not compared" count for the server | caught |
| M9: the day is never shown | caught |
| M12: the oldest name wins (run again after the query changed) | caught |
| M8, M10 (kills rules) | caught |
| **M7** (a missing reading between windows) and **M11** (places in an alliance), kills rules | **not caught: they wait for PR E** |

- **13 more changes to this round's rules were all caught:** no claim; a claim given back after a timeout; a claim kept after a refusal; an answer of any age; a hash with no key; Send Messages enough in a thread; the commands on; stale called "not read"; only newest names can clash; the list dropped with every invalidation (run again after the query changed); a failed End; no isolation; an explicit ID not taken as one. Separately, removing the purge from the tick made its test fail.
- **The name query** (PGlite, one run each: 10,000 players, 200,000 member rows, 1,000 players with an earlier name): the first version (`distinct on`) took 1.3 to 5.3 s, too close to Discord's 3 s. Grouping took 188 to 207 ms. The machine was less busy the second time, so the exact ratio is not certain. The key took 0 to 3 ms. Matching in memory took 0 to 3 ms. The list is 1.13 MB as stored, and the cache holds 2 MB.
- **Queries per request** (SQL statements on PGlite, in-memory test cache):

| Request | Before the reply | After, warm | After, cold |
| --- | --- | --- | --- |
| Name completion | 0 warm; 1 after a sample | none | none |
| "from" completion with an unusable reading | 0 warm; 8 cold | none | none |
| `/kills`, server | 5 | 0 | 9 |
| `/kills`, one alliance, a reading replaced | 5 | 0 | 12 |
| `/player` | 5 | 0 | 12 |
| Post | 5 | 1 (the claim) | not measured |

  In these runs the name list itself was already cached, so "cold" adds only its key. The first load adds the list query. Once a minute, completion also checks the server and switch again (3 statements, worked out from the code and not measured).
- **`pnpm vitest related --run` on all 43 changed files:** 304 of 305 files passed. The one failure was real: the dictionary test refuses a Portuguese phrase ("leitura da lista"). I reworded it, then ran only the tests related to the dictionary: 132 files, 807 tests, all passed. The whole related set was not run again.
- **`pnpm check` did not pass.** It was run in full twice on a very busy computer (load 30 to 43), and not again. No timeout was raised and no test was skipped.
  - **Run 1:** exit 1. 2,560 tests passed and 7 timed out at 10 seconds, in 6 files. No assertion failed. Those 6 files, run one after another in one Vitest command, all passed (71 tests). After this run, only two code comments and the handoff changed.
  - **Run 2, on the final code:** exit 1. Formatting, ESLint and typecheck passed. 2,556 tests passed and 11 timed out at 10 seconds, in 11 files. No assertion failed. No lookup or daily-job test failed. Each of the 11 files was then run in its own command, one at a time, and passed, 88 tests in all: `admin/gate`, `drilldown-sets`, `cross-workspace`, `data-export/route`, `notices/reviews/route`, `manual-event/public-reads`, `manual-event/route`, `img/desk/route`, `insights-sets`, `usual-hours`, `shield-read`.
  - Four files timed out in both runs: `cross-workspace`, `manual-event/route`, `insights-sets` and `shield-read`.
  - Both runs stopped at the tests, before drift and i18n. Run on their own on the final code, both passed.
  - After run 2, only this handoff changed. Its formatting was checked again. **One full passing run, in CI or on a quieter computer, is still needed before the merge.**

## Sample answers (invented data)

English, `/kills`: the data at 13:00 was too old, and a player was renamed since:

```
**Kills gained** · Event · November 14, 2026
From 12:00 ST to End (14:00 ST) · \[OWL\] Night Owls
\[OWL\] Night Owls was read at 13:00 ST, but the game’s data was more than 20 minutes old. Used instead: End (14:00 ST), the nearest usable reading.

`1` Ann · ID 10 · now Anna **+39.3K**
`2` Bo **+150**

Compared: 2 members in both readings.
Kills can come from attacking, defending or reinforcing. Times are ST.
[See these figures on the page](https://laptracker.test/events/1/alliances/1?kills_from=2026-11-14T14%3A00Z&kills_to=end&sort=killsDelta#members)
```

Português, `/kills`, the same question (the line about 13:00 was reworded after the samples were made, so it is written here from the dictionary):

```
**Kills ganhos** · Evento · 14 de novembro de 2026
De 12:00 ST até Fim (14:00 ST) · \[OWL\] Night Owls
\[OWL\] Night Owls foi lida, mas com dados do jogo de mais de 20 minutos, neste horário: 13:00 ST. No lugar, foi usada a leitura utilizável mais próxima: Fim (14:00 ST).

`1` Ann · ID 10 · agora Anna **+39,3K**
`2` Bo **+150**

Comparados: 2 membros presentes nas duas leituras.
Os kills podem vir de ataque, defesa ou reforço. Os horários estão em ST.
[Ver estes números na página](https://laptracker.test/events/1/alliances/1?kills_from=2026-11-14T14%3A00Z&kills_to=end&sort=killsDelta#members)
```

Français, `/player` at an older event:

```
**Ann \[OWL\]** · ID 10 · Événement · 14 novembre 2026
Dernier nom : Anna.
**Plus forte évolution : Kills +39,3K et Might −1,90M entre 12:00 ST et 14:00 ST.**

**Début (10:00 ST)** · Kills 1,00K · Might 5,00M
**12:00 ST** · Kills 1,50K (+500) · Might 4,90M (−100K) · depuis 10:00 ST
**13:00 ST** · Kills 40,3K · Might 3,00M · périmé
**Fin (14:00 ST)** · Kills 40,8K (+39,3K) · Might 3,00M (−1,90M) · depuis 12:00 ST

Périmé : les données du jeu dataient de plus de 20 minutes, donc l’évolution n’est pas calculée.
Les Kills peuvent venir d’une attaque, d’une défense ou d’un renfort. Les heures sont en ST.
[Voir ces chiffres sur la page](https://laptracker.test/players/10?through=1#through)
```

Which player, in the three languages:

```
More than one player has had this name. Run /player again and pick one from the list, or type the ID, like “ID 123”:
Anna \[FOX\] · ID 10 · was Ann
Ann \[OWL\] · ID 99

Mais de um jogador já teve esse nome. Use /player de novo e escolha um da lista, ou digite o ID, como “ID 123”:
Anna \[FOX\] · ID 10 · antes Ann
Ann \[OWL\] · ID 99

Plusieurs joueurs ont porté ce nom. Relancez /player et choisissez-en un dans la liste, ou tapez l’ID, comme « ID 123 » :
Anna \[FOX\] · ID 10 · avant Ann
Ann \[OWL\] · ID 99
```

## What PR E must change

I compared this branch with section 5.2 of the final kills spec, and with the result, link and test rules in sections 2, 3 and 6. None of these changes is made here. The spec compared itself with `0243edcf`, so it doesn't mention this round's work (claims, channels, IDs, text direction). PR E can keep that work wherever it follows the spec.

**Data**

1. Read through `killsReadings`, `eventKills` and `playerEventKills`, through D's cached reads. Replace `rangeReads`, `killsRange` and `playerEvent` in `lookup-reads.ts` (both files). Always use the server result. For one alliance, use its row and `ownMembers`, with no read or cache entry of its own.
2. Calculate nothing here. Remove `membersOf` and its `rankBy`, the `m.kills > 0` filter with `slice(0, TOP)` (it can cut a tied group; use `topOf(…, 10)`), and `biggestLine`. Keep the result's order.
3. **Never replace a reading.** Remove `usedRange` and its `swaps`, `readAt`'s made-up reading (`id` 0), `swapLines`, `swapLine`, `whyUnusable`, `lookup.swap.*`, and `lib/queries/stale-readings.ts` with its cached read and `LookupReads.staleReadings`. A typed time must match a real reading, in the same window as the other one. Otherwise the answer is the spec's `badTime`. Keep the question about the day only for real readings.
4. **The End.** `hasEnd` checks the run's status. The spec needs a finished After with a usable row. A failed End must show `endFailed` and the newest sample with its time; now it is hidden and the answer says only "so far". Use the spec's `end`, with its rules between windows. Accept `w1-end`, `w2-start` and so on. While an End is read again, readers keep the old one (#951), so `endBeingRead` and its message must not stop a Post then.

**`/kills`**

5. Server, comparable: show the sum, then `topOf(members, 10)`. Now there is no sum.
6. Server, not comparable: show the known sum and its alliance count, the missing alliances and `compareAll`, with **no member names**. Now it lists members, and the missing alliances come after them and come only from rows that were found. Expected alliances are `events.alliance_ids`.
7. Alliance: show its figure and the top of `ownMembers`. With no figure, show its nearby real readings with their own times. Show counted, unresolved and never-sent members. Replace "Compared" and "Not compared".
8. Show place ranges, the switch mark and the switcher note, and no switcher in any total. Now each row has one place, and switchers have no mark.
9. Windows: name the window, and show no kills total across windows. Now the answer adds the windows (M7's refusal and the `lookup.kills.windows` line are part of that). When the two readings are in different windows, show each whole window and `noWindowTotal`.

**`/player`**

10. Show the known gain or its reason, then D's timeline (`playerSteps`): from known kills to the next known, clean and newer kills, with both times, the minutes and any switch. Now it uses `throughEvent`, shows kills beside might, and has no gain or reason for the range.
11. "Biggest change" becomes `largest`: above 0, unique, with its minutes and no might beside it. If there are too many lines, keep only the newest. Now the Start's line is kept too.
12. Find the player in all expected alliances. Check `eventsOf`, which lists only events from the player's history that have samples, and the row that gives the name and tag. Keep "ask which player", the ID and the newest name.

**The whole answer**

13. Put these before the first row: title and date, window, state (`final`, `live`, `part` or `endFailed`), the exact readings, the tracker times, missing alliances, counts, and the switcher note. Now the counts and left-out alliances come after the rows, and there are no tracker times. A figure's time is the tracker's, and a sample also keeps its slot's name.
14. Always include `cause` (without "Times are ST."), `time` and the link. If the required text doesn't fit in 4,096 UTF-16 units, send only `tooLong` and the link, with no figures and no button. Now short names keep the answer within the limit, but nothing checks the final length. Count the direction marks too.
15. Replace the text with section 5.2's table and reasons in the three languages. That replaces the rule-words block, `so far`, `compared`, `unpaired`, `unread`, `windows`, `gap`, `noPair`, `few`, `order`, `badTime`, `biggest`, `causes`, `page` and the stale words. Keep the Post, name, day and access text, if it still fits.
16. Autocomplete shows the number of usable alliances out of those expected, and never replaces a reading. Now it says "not read" or "stale".

**Links**

17. An alliance always links to its own page with `sort=killsDelta`, Start to End included. Remove `pageOf`'s two exceptions (Start to End on the event page, and `sort=kills`).
18. The player link adds `kills_from` and `kills_to`, which also set the player's range. Links hold stored keys. `end` is used only when it is stored.

**Post and pause**

19. On a press, compare the resolved keys, the ids and a hash of the whole answer with the answer shown. If anything changed, post nothing and show the new private answer with `changed`. Now a press posts the new answer. The button's id needs the hash: with a 10-digit event id and 15-digit alliance id, it already uses 75 of its 100 characters. Keep the claim as it is, taken after this check.
20. Check `killsPaused()` for every answer, and again just before a post. Nothing is posted with paused gains, and the pause state is never cached.

**Tests**

21. Replace the tests for replaced readings, totals across windows (`lookup-text.test.ts` expects +500) and partial parity. Follow each link to the full page and compare the gain, unresolved count, place or range, order, times and reason. Cover Start to End, a later sample, old keys, two windows, no names in an incomplete answer, the warning before any figure, `tooLong`, the pause (on, off, flag unavailable, set in code), and a changed answer on Post. Add M7's and M11's replacements, so both wrong results fail a test. Keep the registration and refusal tests.

**Questions for the spec's author**

- PT-BR `missing` says "às {time}". That works for "13:00", but not for "Início" or "Fim": this round had to reword the same phrase. Is `{time}` always an hour and minute? If not, the text needs another form.
- The spec doesn't mention the name list, the "now {name}" text or IDs. I assume they stay, and that a new name between the answer and the press counts as a changed answer.

## Open issues

- **Not tested:** a running server, Next's real data cache (the new `versioned` entries included), and Discord itself: the deferred update (type 6), posts after it, whether `channel` and `thread_metadata.locked` are sent, how the direction marks and the embed look, and the 3-second limit. The denied command was not run again. If Discord does not send `thread_metadata.locked`, only people with Manage Threads can post in a thread.
- The name query was measured on PGlite, not on Neon. A list over 2 MB is too large for Next's cache, so each completion would read it again. Long names in scripts that use 3 bytes a character could take it there.
- A name seen only in a sample is not in the name list until the next Start or End. A player seen only in rounds that are not in the history has no player page, so is not in the list either.
- If the server stops after the claim and before the post, nothing is posted, and the person is told to check the channel. Changing `CRON_SECRET` allows one more post of an answer less than a day old.
- The daily purge logs its failures. Like the join requests' purge, it is not among the clean-ups listed under /admin's "Needs you".
- The empty local database from the first round is still in `.pglocal/` (gitignored, stopped).

## Next

- **PR E**, after D: the list above, on the branch the orchestrator names. The commands stay off. `dev` and #931 are not merged into this branch.
- **PR F**, after E is released and D is checked in production:
  1. **First, make both switches off by default in every workspace, OGs included.** `ownerDefaults` (`lib/workspace-features.ts`) turns on everything for OGs, and a new free feature is on by default everywhere else (`CODE_DEFAULTS`). So today, registering the commands would turn them on in every workspace. Test OGs and another workspace, and check that no stored switch or "Copy settings from" has turned either on.
  2. Make `lookupsEnabled()` return true, and replace `lookup-off.test.ts`. Add both commands to `APP_COMMANDS` and `COMMAND_FEATURE` (`lib/app-commands.ts`). Their switches then appear on the officers' card.
  3. Update the tests that keep them out: `lib/app-commands.test.ts`, `lib/private/invite.test.ts`, `app/api/admin/discord-command/route.test.ts`, `app/api/admin/workspaces/features/route.test.ts`, and the `discord` and `features` route tests under `app/(private)/api/w/[slug]`. Test that a workspace with both switches off gets neither command.
  4. Update the /admin help for registering commands (`lib/copy-admin-workspaces.ts`), the patch notes and the guide screenshot of Alliance settings → Features.
  5. Turn both switches on in one approved test server only, for the spec's V6 check. Then turn them off, and check that answers, autocomplete and old Post buttons are refused. Other servers come after that.
  6. **Never run `pnpm discord:register`.** It ignores the switches, so from PR F on it would register both commands. This handoff has no other registration step.
- **Follow-up:** "Translate for everyone" (`placesFor`) checks only Send Messages to post in the channel, in threads too.
- **Follow-up:** the event page says that members not counted "left or joined between the two readings". Some of them have unknown kills instead.
- **Follow-up:** the comment in `scripts/discord-register-command.ts` still says the app has three commands.

What was missing from the task prompt? Whether phase 0 is for everyone in the server or for officers only (D169 can be read either way). For the second round, the full text of the review: I had its tests and the list of fixes, but not its findings.

PR: https://github.com/daniro-san/LAPTracker/pull/949

## Note 2026-12-04 (feat/922-discord-lookups-v2): PR E, on D173

The branch `feat/922-discord-lookups` (PR #949) was 152 commits behind `dev` and checked out in another worktree, so this work is on `feat/922-discord-lookups-v2`, cut from `origin/dev` at `dccebb5a`. PR #949's four commits were cherry-picked onto it (one conflict, `lib/app-context.test-helpers.ts`: both the new `join` and the `versioned` ids kept). The commands stay off (`lookupsEnabled()` is false, not in `APP_COMMANDS`).

### Built

- **Same reads as the pages.** `/kills` answers from `sharedKillsRange`, the read Kills by time and the alliance member list use; on `dev` it carries D173's result (`rangeFromGains`). `/player` answers from `throughEvent(readings, steps)` with `loadPlayerSteps`, as "Through the event". Nothing in `lib/private/lookup-*.ts` ranks, sums or picks a largest change: places, order, totals, place ranges, the switch mark and the largest rise (`PlayerStep.largest`) come from `lib/kills.ts`.
- **What each answer shows.** `/kills`: event and date ("so far" with no End), the two readings, "Tracker data: … to … ST", the reasons the page shows (`times_apart`, `overlap`, the own-list note, alliances not read), then "Kills gained · Members counted · Alliances counted", then the top places (`topOf(…, 10)`, place ranges such as `1–2`), the count not compared, the causes line and the link. A range that can't be compared lists no member. `/player`: the name and alliance at that event, ID, newest name, the largest rise with its tracker times and minutes, then each reading's kills and might with changes (kills changes are D173 steps; "kills since {time}" when the step starts earlier; "changed alliance"), at most the 20 newest lines.
- **No stand-in readings (D173 point 4).** A typed time must name a real reading. A reading an alliance lacks answers "This alliance has no reading at {time}." with the link and no figures; with no alliance read, "No alliance has a usable reading at {time}." Removed: `usedRange`, the made-up reading, `swapLine`, `whyUnusable`, `lib/queries/stale-readings.ts`, `endBeingRead` and their words. Autocomplete marks such a reading with the page's own "{time} · not read".
- **Windows (point 6).** Two readings in different windows are refused with a line saying so.
- **Pause (point 8).** `paused()` (`killsGainsPaused`) is read for each answer, the Post re-run included. Paused: `/kills` says gains are not known, with the link; `/player` shows Total kills and might, no kills change, the same line, and no Post button. A press made before the pause posts nothing and replaces the private answer.
- **Unknown is never 0.** An unknown total reads "not known"; an unknown member is left out of the list and counted under "Not compared".
- **Words.** The kills rule's lines (reasons, own-list note, switch mark, empty lists, not read, tracker times) are the pages' own dictionary (`lookup-words.ts` `page`, `asOf.span`), so the answer and the page say the same thing. The desk gained Russian (#1045) since PR #949, so `lookupRu` and the two switch names in Russian were added; Discord's locale `ru` now gets Russian.
- **Limits.** Besides 10 a minute per person, 60 a minute per server, counted in `auth_attempts` under `lookup:ws:<workspace id>` (never the guild id).
- **Review fix.** The player-name list counted an End before it finished; it now uses `storedPhase`, as the player page.

### Decisions

- The D173 spec's section 5.2 texts (`kills-spec-final.md`) were not available here. Where the page already says a thing, the answer uses the page's words; the rest are new keys in `dictionary.lookup.ts`.
- A server range that can't be compared lists no member (PR E list item 6), though the page's Kills by time lists them without places: a list with no places reads as a ranking.

### Deviations from "What PR E must change"

Not done, as follow-ups: 4 (a failed End doesn't show `endFailed` with the newest sample; the heading says "so far"), 7 (an alliance missing a reading gets no nearby real figures, only the line and the link; unresolved and never-sent members are not counted apart), 10 (no line for the range's known gain in `/player`), 12 (`eventsOf` unchanged), 14 (no `tooLong` fallback; answers stay under 4,096 by their caps, tested), 16 (autocomplete doesn't count usable alliances), 18 (the player link has no `kills_from`/`kills_to`), 19 (a press posts the fresh answer; it doesn't refuse a changed one with `changed`).

### Verified

- Route tests on PGlite (`app/(private)/api/discord/interactions/`, 7 files): 84 tests pass. `/kills` is compared with the rendered event page (`ServerKillsByTime`, `prerender`) and the alliance page's `memberRange`.
- Deliberate breaks, each restored with `git checkout` and checked with `git status`; every one failed a test: pause ignored in `/kills`; pause ignored in `/player`; a private value in the answer (privacy test: `findBlockedKeys` and the stored x/y/online values); an unknown total shown as 0; the `times_apart` line dropped; rows re-ordered; a nearby reading standing in for a missing time; two windows compared; no per-server limit; a not-read alliance answered with figures; the names list using unfinished Ends. One more break (unpaired members as 0 gains) was not caught: `topOf` already drops a gain of 0, so it could not reach the answer; the unknown-total test replaced it.
- `pnpm vitest related --run` on the 43 changed files: exit 0, 404 files, 2,942 passed, 23 skipped.
- `pnpm check`, through `heavy.sh`: first run exit 1, only because the desk i18n stamps for the new PT-BR, FR and RU words were missing (every key had its text; prettier, ESLint, tsc, 4,014 tests and drift passed). After `pnpm i18n:stamp` (only the three `lib/private/stamps/*.json` changed), second run exit 0: 579 test files passed, 5 skipped; 4,014 tests passed, 27 skipped; i18n up to date.
- Adversarial privacy and abuse review (separate agent): pass with should-fix. Fixed: the names list's unfinished Ends. Left as notes: completion speed on a cold names list (not measured on Neon); the pause flag read twice in one answer (a flip in between can show blank changes with a Post button; the Post re-checks); 31-bit row-id packing in `player-names.ts`; the per-person key is an unsalted hash of the Discord id (as `/join`).
- Not run: a real Discord server, Neon, e2e (no lookup e2e spec exists).

### Open issues

- The list above. The PR F steps in "Next" are unchanged: switches off by default everywhere first, then `lookupsEnabled()`, `APP_COMMANDS`, a test server, and never `pnpm discord:register`.
- The PT-BR, FR and RU texts added here have no native review.

### Next

- PR F, as above, after the owner checks this on a test server.
- Follow-ups: PR E items 4, 7, 10, 12, 14, 16, 18, 19; read the pause once per answer; measure the cold name list on Neon.

What was missing from the task prompt? That PR #949 already existed with a full first version and a list of 21 changes for this PR, and the D173 spec's Discord texts.

PR: (added by the orchestrator)
