# feat/922-discord-lookups

Issue #922, phase 0 of D169: the Discord commands `/kills` and `/player`. No model, no text sent to any AI, no upstream call, no new dependency, no migration.

## Built

- **`/kills event from to [alliance]`** (`lib/private/lookup-kills.ts`): the 10 biggest kill gains between two readings of a public event. It names both readings with their times in ST, how many members were compared, and how many were not because they had no kills figure in both readings. Only gains above 0 are listed.
- **`/player name [event]`** (`lib/private/lookup-player.ts`): the player's kills and might at each reading, each change with the reading it is counted from, and the biggest kills rise (the player page's own rule). Without `event`, it uses the newest event with 15-minute readings that the player was in, as the page does. At most 20 lines: the Start and the newest ones. The answer says how many lines are left out.
- **Missing readings.** When an alliance was not read at a chosen time, the answer says so and names the nearest usable reading it used instead. A time typed by hand (`12:10`) that has no reading is handled the same way. A time outside the event's readings is refused, and the reply gives their range. For the whole server, alliances not read at one of the two times are named and left out. A missing figure is "not read" or "—", never 0. Until the End is read, the event says "so far".
- **Links.** Every answer with figures links to the page with the same event and readings. The figures come from the pages' own shared cache entries (`app/_ui/public-reads.ts`), passed in by `app/(private)/api/discord/interactions/lookup-reads.ts`. `lib/queries/kills-range.ts` and `app/_ui/` are not changed.
- **Completion** for every option (`lib/private/lookup-choices.ts`): at most 25 choices of at most 100 characters, matched in memory. Player names come from one new cached read, `playerNames` (`lib/queries/player-names.ts`: uid, newest name and tag; at most 10,000 players). What a person types is never an SQL parameter or a cache key. Each player choice shows the player's ID, because two players can have the same name.
- **Who sees an answer, and limits** (`lib/private/discord-lookup.ts`, `discord-lookup-run.ts`): only the asker sees the answer. "Post to channel" appears only when the asker may write in that channel. The press must come from the asker's own private message. It checks the permission, server, switch and limit again, and runs the whole lookup again. An event hidden in the meantime is not posted, and its figures are removed from the private message. The button is removed at the first press. The public post says who asked.
- 10 lookups a minute per person, Post presses included, counted in `auth_attempts` under a hash of the Discord id. Every message sends `allowed_mentions: { parse: [] }`. Names and tags are cut, then escaped with `discordCallout`.
- Logs hold codes and milliseconds only. A failed check is replaced by a fixed code, and a failed read logs a code only, so an error that quotes a parameter never reaches `app_errors`.
- **Switches** (D126): `discord_kills` and `discord_player`. Both are free, so they are on by default, like `/join`. Labels added on /admin and in Alliance settings (EN, PT-BR, FR).
- **Analytics:** `discord_command_used` gets `command: kills` and `command: player`. A Post press is not counted. The tracking plan is updated.
- **Copy:** `lib/private/dictionary.lookup.ts` in EN, PT-BR and FR, in the asker's Discord language (the D101 mapping; any other language reads English). The /admin help for registering the commands now names the slash commands.

## Decisions

- **Who may ask: anyone in a server with a workspace.** D169's phase 0 says "Players can run" the commands. I read its "Who may ask … only officers" paragraph as about phase 1's `/ask`, because it says that at a limit "the answer points to the phase 0 commands". Please confirm. Limiting them to officers would be one check in `admit`, plus one for completion.
- **The page for one alliance from the first reading to the last** is the event page, not the alliance page. For that range the alliance page shows its ordinary Start-to-End list, which counts an unknown kills figure as 0 and, with no End, has no change. The answer uses the event page's own data, filtered to the alliance; a member who switched alliances counts in the later one. Places are counted within the alliance. For any other range, the alliance page shows the same figures as the answer. Its link sorts by `± Kills` when the Start and End are both usable, else by Kills.
- **Links and Post buttons use explicit reading keys** (`start`, a slot, or `end` once the End is read). On `feat/931-live-event-pages`, `end` follows the newest reading while the event runs. "So far" uses that branch's rule: no finished End.
- `/player` offers only events with 15-minute readings that the player was in, as the page's picker does.
- **Numbers are the pages' compact ones** (`+38.8K`), which the page shows first. "Exact numbers" on the page shows the full ones.
- **Deferred reply.** Before replying, the route checks the server, the switch and the limit. The figures are read after the reply, through `after`. Completion cannot be deferred. Its check of the server and switch is kept for 60 seconds in this server instance's memory, never in a shared cache: a guild id and a command name, only when the command is on. A command turned off may still complete public names for up to 60 seconds, but its answer is refused at once.
- A public post is in the asker's language, the same as the answer they chose to post, as with "Translate for everyone".

## Deviations

- None from the task. `app-commands.test.ts` and three route tests that list the exact registered commands now include the two new ones. They still check that a turned-off command is left out.

## Verified

- `pnpm vitest related --run` on the changed files (before the fixes below): 292 of 296 files passed, with 5 failures. None was a timeout. Four tests listed the exact registered commands. The fifth was the dictionary's wording rule ("sem leitura em"), so I changed the Portuguese text. The six affected files then passed (67 tests). I did not run the full related set again after that; the full suite in `pnpm check` covers it.
- `pnpm check`: the first run failed at ESLint, with 5 errors in the new test file. This was fix round 1 of 2: the file is now three test files and two shared helpers. The second run passed: 453 test files passed and 2 skipped, 2,505 tests passed and 4 skipped, with drift and i18n clean. After that I changed only two comments and this file. The results of the final run on the commit are in the agent's report.
- `next build` compiled with invented values.
- **Tests:** 28, in `lookup-kills`, `lookup-player` and `lookup-access` (`app/(private)/api/discord/interactions/`). They send signed requests to the real route on PGlite. The parity tests follow the answer's own link. For the server, and for an alliance from Start to End, they render `ServerKillsByTime`. For part of an event, they compare with `memberRange`. They also cover every edge case and privacy check in the task.
- **Queries per request** (SQL statements on PGlite, invented data; one test run, so the times are only a rough guide):

| Request | Before the reply | After the reply, warm cache | After the reply, cold cache |
| --- | --- | --- | --- |
| Completion, any option, warm cache | 0 | none | none |
| Completion, cold cache (also the first check of a server and command, 3 statements) | name 4, event 6, from 5, alliance 5 | none | none |
| `/kills`, whole server | 5 | 0 | 6 |
| `/kills`, one alliance | 5 | 0 | 8 |
| `/player` | 5 | 0 | 12 |
| Post to channel | 5 | 0 | not measured |

  The 5 statements before the reply: find the workspace, read its features (2), and count the lookup (2). Replies took 5 to 11 ms, and cold completions 11 to 88 ms. Completion after the 60-second check expires, with the figures still cached, takes 3 statements. I worked that out from the code and did not measure it.

## Sample answers (invented data)

English, `/kills`, whole server:

```
**Kills gained** · Event · November 14, 2026
From 12:00 ST to 13:00 ST · every alliance read at both times

`1` Ann \[OWL\] **+38.8K**
`2` Cy \[FOX\] **+12.0K**
`3` Bo \[OWL\] **+100**

Compared: 3 members in both readings.
Kills can come from attacking, defending or reinforcing. Times are ST.
[See these figures on the page](https://laptracker.test/events/1?kills_from=2026-11-14T14%3A00Z&kills_to=2026-11-14T15%3A00Z#kills-by-time)
```

English, `/kills` for one alliance that missed the 13:00 reading:

```
**Kills gained** · Practice round · November 14, 2026
From 12:00 ST to End (14:00 ST) · \[OWL\] Night Owls
\[OWL\] Night Owls wasn’t read at 13:00 ST. Used instead: End (14:00 ST), the nearest reading.

`1` Ann **+39.3K**
`2` Bo **+150**

Compared: 2 members in both readings.
Kills can come from attacking, defending or reinforcing. Times are ST.
[See these figures on the page](https://laptracker.test/events/2/alliances/1?kills_from=2026-11-14T14%3A00Z&kills_to=end&sort=killsDelta#members)
```

English, `/player`:

```
**Ann \[OWL\]** · Event · November 14, 2026
**Biggest change: kills +38.8K and might −1.90M between 12:00 ST and 13:00 ST.**

**Start (10:00 ST)** · Kills 1.00K · Might 5.00M
**12:00 ST** · Kills 1.50K (+500) · Might 4.90M (−100K) · since 10:00 ST
**13:00 ST** · Kills 40.3K (+38.8K) · Might 3.00M (−1.90M) · since 12:00 ST
**End (14:00 ST)** · Kills 40.8K (+500) · Might 3.00M (0) · since 13:00 ST

Kills can come from attacking, defending or reinforcing. Times are ST.
[See these figures on the page](https://laptracker.test/players/10?through=1#through)
```

Português, `/kills` in a running event:

```
**Kills ganhos** · Live round · 14 de novembro de 2026 · **até agora**
De 12:00 ST até 13:00 ST · \[OWL\] Night Owls

`1` Ann **+38,8K**
`2` Bo **+100**

Comparados: 2 membros presentes nas duas leituras.
Os kills podem vir de ataque, defesa ou reforço. Os horários estão em ST.
[Ver estes números na página](https://laptracker.test/events/3/alliances/1?kills_from=2026-11-14T14%3A00Z&kills_to=2026-11-14T15%3A00Z&sort=kills#members)
```

Português, `/player`:

```
**Ann \[OWL\]** · Evento · 14 de novembro de 2026
**Maior mudança: kills +38,8K e might −1,90M entre 12:00 ST e 13:00 ST.**

**Início (10:00 ST)** · Kills 1,00K · Might 5,00M
**12:00 ST** · Kills 1,50K (+500) · Might 4,90M (−100K) · desde 10:00 ST
**13:00 ST** · Kills 40,3K (+38,8K) · Might 3,00M (−1,90M) · desde 12:00 ST
**Fim (14:00 ST)** · Kills 40,8K (+500) · Might 3,00M (0) · desde 13:00 ST

Os kills podem vir de ataque, defesa ou reforço. Os horários estão em ST.
[Ver estes números na página](https://laptracker.test/players/10?through=1#through)
```

Français, `/kills` with a missed reading:

```
**Kills gagnés** · Practice round · 14 novembre 2026
De 12:00 ST à Fin (14:00 ST) · \[OWL\] Night Owls
\[OWL\] Night Owls : alliance non relevée à 13:00 ST. Relevé le plus proche, utilisé à la place : Fin (14:00 ST).

`1` Ann **+39,3K**
`2` Bo **+150**

Comparés : 2 membres présents dans les deux relevés.
Les Kills peuvent venir d’une attaque, d’une défense ou d’un renfort. Les heures sont en ST.
[Voir ces chiffres sur la page](https://laptracker.test/events/2/alliances/1?kills_from=2026-11-14T14%3A00Z&kills_to=end&sort=killsDelta#members)
```

Français, `/player`:

```
**Ann \[OWL\]** · Événement · 14 novembre 2026
**Plus forte évolution : Kills +38,8K et Might −1,90M entre 12:00 ST et 13:00 ST.**

**Début (10:00 ST)** · Kills 1,00K · Might 5,00M
**12:00 ST** · Kills 1,50K (+500) · Might 4,90M (−100K) · depuis 10:00 ST
**13:00 ST** · Kills 40,3K (+38,8K) · Might 3,00M (−1,90M) · depuis 12:00 ST
**Fin (14:00 ST)** · Kills 40,8K (+500) · Might 3,00M (0) · depuis 13:00 ST

Les Kills peuvent venir d’une attaque, d’une défense ou d’un renfort. Les heures sont en ST.
[Voir ces chiffres sur la page](https://laptracker.test/players/10?through=1#through)
```

## Open issues

- **Not tested: Next's real data cache inside `after`, real response times, and Discord itself.** I built the app and started an empty local Postgres, but permission was denied for the command that loads invented data, links an invented server to a workspace and turns on statement logging. I did not look for another way to do those writes. No signed request reached a running build. Discord's 3-second limit, the cache in `after`, and how Discord shows the embed, its links and the Post button still need one check on a real server. The statement counts above are from PGlite with the in-memory test cache.
- Not tested: `playerNames` at production size. It reads every Start and End member row of the public history, once after each write that clears the shared cache, when someone next uses `/player` or completes a name.
- Completion has no limit per person, because counting each key press would need a database write. A warm key press reads nothing from the database. Discord signs every request, and its signature is checked.
- I could not check what Discord does after a press on a Post button whose private message has expired.
- The local cluster is stopped. Its folder `.pglocal/` (gitignored) is still in the worktree because `rm -rf` is refused. It holds only an empty, migrated database.

## Next

- **Owner, after the release: register the commands.** On /admin, go to Workspaces → Discord and press **Register the Discord command**. It registers each workspace's turned-on commands in its Discord server, `/kills` and `/player` included. Each server should then say "registered". Officers can do it for their own server instead: Alliance settings → Discord → **Check**. Do not use `pnpm discord:register`, which registers every command, even those turned off. The bot needs no new permission.
- Then run each command once in a real server and press "Post to channel" once. Check that the first reply comes within 3 seconds.
- When `feat/931-live-event-pages` and `feat/939-event-results-nav` merge, run the parity tests (`lookup-kills.test.ts`) again. They call `ServerKillsByTime` and `memberRange` directly. If #939 moves the Kills by time section to another address, update `pageOf` in `lib/private/lookup-kills.ts`: the tests check the anchor but do not load the address.
- **Follow-up, existing bug:** the event page says members not counted "left or joined between the two readings". It also counts members whose kills are unknown in one of the readings. The Discord answer says only that they have no figure in both readings.
- **Follow-up, existing bug:** before #931, "Through the event" on the player page counts what changed between an event's windows (D160) as a change. `/player` uses the same lines, so it does too until #931 merges.
- **Follow-up:** the comment in `scripts/discord-register-command.ts` still says the app has three commands.
- This adds an entry for the patch notes. The new-alliance guide needs a new screenshot of Alliance settings → Features, which has two new switches.

What was missing from the task prompt? Whether phase 0 is for everyone in the server or officers only, because D169 can be read either way; and that the alliance page's Start-to-End list counts unknown kills as 0, so it can't show the same figures as the answer for that range.

PR: (added by the orchestrator)
