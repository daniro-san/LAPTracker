# fix/954-window-gap: no figure counts the time between two event windows (#954, PR #957)

## Built

Each window is worked out from its own readings, and the windows are added up (D160). Everything here applies only to events with several windows. Events with one window keep every figure and text.

**First part (reviewed at `bb5b801a`).** On dev, these views counted the time between windows: live standings with the kills total and the busiest share, the fight clock, War turnout so far, ± Might and ± Kills on the alliance page, "Through the event", the `*` split and the base of Movers' percent.

**After the review (items 2–5) and the #951 agent's case:**

| Item | Before | Now |
| --- | --- | --- |
| 2. Unknown kills | Not sent at window 2's Before: 1,101,470 at the End. At window 1's After: −1,099,830. At both: 1,320 | 310, 170 and 160, the same in the standings, ledger and turnout. In each window, a member with unknown kills at either reading used has no known gain there. Member figures add up the windows with a known gain, or show "—" |
| 3. Shares | An alliance with no total was in the busiest 30 minutes and the shares (100%, slots up to about 203%) | It is in no bar, interval split, busiest span or share on the event page, fight clock and compare pulse (the same case: 18.75%). The page names those left out, or gives their number (`ledger.noTotal`, 17 languages). When no alliance has a total, the pages say that, not "too few readings" or "no readings" |
| 4. `*` split | Counts were Start to End, amounts per window: 4 people beside 1 person's kills | Both count the same joins and leaves, window by window, and the lines open no list. "Without them" is the standings' figure for the same readings. The plain `*` and "members left" count people who left inside a window |
| 5. "Stale" | Shown when the Start and the latest reading were both fresh | `killsRange.gap` |
| Window 1's End missing (#951 agent) | dev: "During the event" showed 2,154 kills per alliance, gap included | `bb5b801a` already handled it. Between windows: the known part (6 kills) at its real time (02:30). In window 2 and at the End: "—" |

**After the second review (of `6d5adef5`), items 1–5:**

| Item | Before | Now |
| --- | --- | --- |
| 1. Shares | The bars could have kills that the total did not, so shares were wrong (100%, and one of 45%) | With several configured windows, the pulse, fight clock, compare pulse and interval splits show "—" instead of every percentage. A split leaves out its two lines about shares and draws its bars against the biggest gain. The bars, the busiest time and the kills that were shown with it stay |
| 2. An unknown change | When nobody in an alliance had a known gain in any window, its change was 0 in the standings, ledger, summary, link card, compare, history, kill share and Kills by time. Live bars said "No update from the game" | "—", with its might change kept. The alliance is in no kills bar and not in the kill share. The pulse names it (the fight clock and compare pulse give the number), kill share lists it with "—", and compare's totals say how many alliances their kills leave out. Someone who joins in a window has a known gain from their first reading there. If at least one gain is known, a real 0 stays. A live interval with no known gain is "No reading" |
| 3. Incomplete totals | No note beside most totals | One note, `killsRange.windows`, in the places listed below, even when every gain is known. It replaces the old windows text |
| 4. `*` | Compare and history counted who left Start to End | They add up who left inside each window, as the ledger does (`leftInWindows`) |
| 5. Unprotected rules | No tests | One test each; see Verified |

### The note and where it is

`WindowsNote` shows `killsRange.windows`: "Changes in Might and Kills during the event count only inside its windows. Unknown kills are left out, so totals may be incomplete." It must always be true. It says "changes", not "kills gained", because an alliance's total also has the kills that joiners brought. It says "during the event" because histories and the ledger can also show the change since the previous event, which is not limited to the windows.

- **Event page:** above the ledger (once it has an End), under "Kills so far", in the pulse and its interval split, above the standings, under the Movers title (alliances and members), above the Kills by time totals (every range), in War turnout (so far and at the End) and in kill share.
- **Alliance page:** inside the summary, under the Movers title, above the member list, or instead at its Kills by time picker for a range other than Start to End.
- **`*` split:** in the open panel, under "Without them".
- **Histories:** inside each affected event's card, for alliances and players.
- **"Through the event":** under its list, in place of the old text.
- **Compare:** under the "All alliances" title, above the alliance cards, the members and the player card, and for each affected event in the pulse. The first four name the event when only one of the two has several windows.
- **Other pages:** each affected event on the fight clock, and each alliance's turnout on the merge page.
- **Outside the pages:** the alliance link preview's text, in the page's language, and the Discord text when it has turnout or gains. The event and player link previews have no kills change, so they have no note.
- **Pictures:** "Known kills only" (`discord.image.knownKills`, English only, D48) is over Kills ▲ and over turnout in the Discord picture, which is 22 px taller for each label. On the alliance link card, it is under the kills change. At phone size it is as large as the change above it, so no figure was removed.

Where the flag comes from: the event page, compare, the pulse, the fight clock, live turnout, Kills by time, the Discord text and picture's kills, kill share and the link card picture use the configured windows. The alliance page and its link preview, the histories and turnout at the End use the End's window, which is above 1 only with several windows. `several` is absent with one window, and the public API removes it.

### Text in every language

Changed: `killsRange.windows` (it had `{n}`; it now has no placeholder) and `ledger.noTotal` (`{list}`). `noTotal` used to say "Alliances with no event total". That is not true when only the kills are unknown, or in kill share, where the ledger can still have a total. "Known kills only" is new and English only.

| Language | `killsRange.windows` | `ledger.noTotal` |
| --- | --- | --- |
| en | Changes in Might and Kills during the event count only inside its windows. Unknown kills are left out, so totals may be incomplete. | Alliances with missing or unknown figures, not counted here: {list} |
| de | Änderungen bei Might und Kills während des Events zählen nur innerhalb der Event-Fenster. Unbekannte Kills werden nicht gezählt, daher können Gesamtwerte unvollständig sein. | Allianzen mit fehlenden oder unbekannten Werten, hier nicht gezählt: {list} |
| es | Los cambios de Might y Kills durante el evento solo cuentan dentro de las ventanas del evento. Los Kills desconocidos no se cuentan, así que los totales pueden estar incompletos. | Alianzas con cifras que faltan o desconocidas, no se cuentan aquí: {list} |
| fr | Les évolutions de Might et de Kills pendant l’événement ne comptent que dans les fenêtres de l’événement. Les Kills inconnus ne sont pas comptés, donc les totaux peuvent être incomplets. | Alliances aux chiffres manquants ou inconnus, non comptées ici : {list} |
| id | Perubahan Might dan Kills selama event hanya dihitung di dalam jendela event. Kills yang tidak diketahui tidak dihitung, jadi totalnya mungkin tidak lengkap. | Aliansi dengan angka yang tidak ada atau tidak diketahui, tidak dihitung di sini: {list} |
| it | Le variazioni di Might e Kills durante l’evento contano solo all’interno delle finestre dell’evento. Le Kills sconosciute non vengono conteggiate, quindi i totali possono essere incompleti. | Alleanze con numeri mancanti o sconosciuti, non conteggiate qui: {list} |
| ja | イベント中の Might と Kills の変化は、イベント区間の中だけを数えます。不明な Kills は数えないため、合計が不完全な場合があります。 | 数字がないか不明のため、ここでは集計外の同盟：{list} |
| ko | 이벤트 중 전투력과 처치의 변화는 이벤트 구간 안에서만 세요. 미상인 처치는 세지 않으므로 합계가 완전하지 않을 수 있어요. | 숫자가 없거나 미상이라 여기서 집계에서 뺀 연맹: {list} |
| nl | Verschillen in Might en Kills tijdens het event tellen alleen binnen de eventvensters. Onbekende Kills tellen niet mee, dus totalen kunnen onvolledig zijn. | Allianties met ontbrekende of onbekende cijfers, hier niet meegeteld: {list} |
| pl | Zmiany Might i Kills podczas wydarzenia liczą się tylko w oknach wydarzenia. Nieznane Kills nie są liczone, więc sumy mogą być niepełne. | Sojusze z brakującymi lub nieznanymi liczbami, tu niewliczone: {list} |
| pt-BR | As mudanças de Might e Kills durante o evento só contam dentro das janelas do evento. Kills desconhecidos não são contados, então os totais podem estar incompletos. | Alianças com números ausentes ou desconhecidos, não contadas aqui: {list} |
| ru | Изменения мощи и убийств за событие учитываются только внутри окон события. Неизвестные убийства не учитываются, поэтому итоги могут быть неполными. | Альянсы, данных которых нет или они неизвестны, здесь не учтены: {list} |
| sv | Förändringar av Might och Kills under eventet räknas bara inom eventfönstren. Okända Kills räknas inte, så summorna kan vara ofullständiga. | Allianser med siffror som saknas eller är okända, räknas inte här: {list} |
| th | การเปลี่ยนแปลงของ Might และ Kills ระหว่างกิจกรรมนับเฉพาะภายในช่วงของกิจกรรม ไม่นับ Kills ที่ไม่ทราบ ยอดรวมจึงอาจไม่ครบ | พันธมิตรที่ตัวเลขขาดหายหรือไม่ทราบ ไม่นับที่นี่: {list} |
| tr | Etkinlik sırasındaki Might ve Kills değişimleri yalnızca etkinlik pencereleri içinde sayılır. Bilinmeyen Kills sayılmaz, bu yüzden toplamlar eksik olabilir. | Rakamları eksik veya bilinmeyen, burada sayılmayan ittifaklar: {list} |
| uk | Зміни Might і Kills під час події враховуються лише в межах вікон події. Невідомі Kills не враховуються, тож підсумки можуть бути неповними. | Альянси, у яких цифр бракує або вони невідомі, тут не враховані: {list} |
| vi | Thay đổi về Lực Chiến và Tiêu diệt trong sự kiện chỉ tính trong các cửa sổ sự kiện. Số tiêu diệt chưa rõ không được tính, nên tổng có thể chưa đầy đủ. | Liên minh có số liệu bị thiếu hoặc chưa rõ, không tính ở đây: {list} |
| zh-CN | 活动期间 Might 和 Kills 的变化只计入活动时段之内的部分。未知的 Kills 不计入，因此总计可能不完整。 | 数字缺失或未知、此处未计入的联盟：{list} |

### Every reader and where its total comes from

| Readers | Source | Null rule now |
| --- | --- | --- |
| Ledger, event link card, alliance Movers, compare's alliances, the End's Discord text and picture | `getEventDetail`, stored totals through `windowedStart` | `unknownKills` corrects the totals of the rows between windows, or makes them null when nobody in the alliance has a known gain; they are used only for changes and never shown |
| Alliance summary and its link card | `getAllianceDetail`, the same way | the same |
| Alliance history | `allianceHistory`, the same way | the same |
| Member Movers, compare's members, compare one player, player history, Me's kills thanks | `windowedStart`, which keeps each window's kills in `windowKills` | `delta`, with `knownKills` (Me calls `knownKills` itself; KvKs only) |
| Member list (± Kills and its order), War turnout (so far, End, Discord text and picture), Kills by time | each member's kills at each window's readings | `knownKills`, with a window's readings from `memberGap` (the list and turnout) or `innerKills` (Kills by time) |
| Live standings, kills total, pulse, fight clock, compare pulse | `memberGains` and `pulseOf` | in SQL, when `event_windows` has several rows |
| Kill share vs might share | `stayedGains`, per window | in SQL, from `event_windows` |
| `*` split | `rosterChanges`, per window | a joiner unknown at the first reading counts all their kills at the After as brought in; unknown at the After, they brought 0 |
| "Through the event" | one change per step | unknown gives "—", as before |
| KvK matchup, recap, debrief, desk map, Insights, Follow-up | KvKs only, one window | no change |
| Ranks, level, members, joined and left, "since the previous event", daily history, the API | no event kills total | no change |

Live views use the configured windows. Views of an event with an End use the End's window number, which is more than 1 only with several windows. `event_windows` decides that when the End is stored. Two shared places, `delta` with `knownKills` and `unknownKills`, cover most final readers, so this was not a large change.

## Decisions

- D15 has a narrow amendment dated 2026-11-28, for events configured with several windows, until D173. It is based on the owner's answer on #929 ("unknown kills at either reading never count as a gain, on any page"). War turnout counts members with a known gain in at least one window, so a member whose kills are always null is not in its count. The D160 and D69 amendments of this branch were corrected.
- "Counted as 0" is not shown in these events. The text stays in every language because events with one window still use it.
- A window's finished After is a reading for the standings and turnout. The total between windows is then window 1's result, and it keeps the gains of people who leave later.
- An alliance with no total is left out of the whole pulse, not only its shares, so the bars, busiest span and splits cover the same alliances.
- An unknown change is `{ power, kills: null }` (`Change`), only with several windows. With one window, null kills still leave no change, as before. Player figures follow the same rule, so their might change stays too.
- The coordinator decided the five items of the second review. These choices were made here:
  - A live interval with no known gain, for any alliance left in it, uses the existing "No reading".
  - Whole-server Kills by time shows "—" only when no member has a known gain.
  - Compare's kills totals and their percent base use only the alliances whose kills change is known in both events. The might totals did not change.
  - The merge page's turnout also has the note, because it is the same figure.
  - On the alliance link card, "—" for an unknown kills change shows only when the might change is known.

## Deviations

- The `*` split, the plain `*` and Movers' percent are figures at the End. They were wrong for the same reason, so they are fixed here.
- The two changed texts (and the round 2 text one of them replaces) were translated in this session, following the translator's rules and each file's own words, and then stamped. The skill uses one agent per language; none was started, so no one else has checked the translations. French and German were seen on pages. The coordinator is arranging a check of the languages the reviewer could not judge.
- `lib/compute.test.ts`, a D160 property test: the old test said that unknown kills in any window make the whole change null. The D15 amendment replaces that rule, so the test now checks the new one (with no known kills, might stays and kills are null; with one window, there is still no change), with two fixed examples, worked out without `knownKills`, on the same random inputs.

## Verified

Everything below is for the second review's fixes, with invented data only. The checks from the first two rounds are in this file's history (`6d5adef5`).

- **Reviewer's cases** (copies; their files were not changed):
  - `trust`: A, A-live, E and G now give "—" or null in every view, with might kept and the alliance named. F's real 0 stays 0. In E, the alliance's kills also leave the bars, so the busiest 30 minutes go from 120 to 60. S3b and M no longer count someone who left between the windows on compare and history. S5's Kills by time total is null. Every event with several configured windows has a null share. Nothing else changed, and S2 (one window), W0 and W1 did not change.
  - `trace` is the same, because it shows why the bars can add up to more than the total.
  - `cases`, compared with round 2: only shares changed. Its `clock` list only has slots with a share, so it is now empty.
- **Model:** the reviewer's `model2`, changed in a temporary copy to the new rules, for 2–4 windows. Half of the events have nulls (6%, 50% or 85% of kills), and in a fifth of them every kill in alliance 1 is null. It found no differences in 300 live and 300 final events: 743 standings, 1,037 pulse parts, 263 "not counted" lists, 900 ledger rows (also in compare and history), 759 splits, 344 "Without them" figures, 212 kill shares with their left-out alliances, 229 compare totals (55 with an unknown alliance), 577 `left` counts (compare and history) and 973 Kills by time members. 71 alliance changes were unknown and 91 Kills by time totals were "—". No unknown value became 0, and no share appeared in the pulse or fight clock. A shorter run of the final figure code (120 live and 120 final events) found none either. In 4 of the 300 live events, the bars still add up to more than the total, which is why shares are hidden. The model's first run had three expected differences, so its copy was corrected before these runs: two because might now stays, one because a "—" has no split.
- **One window:** compared with dev at `33fcf447` (`40ff8bb1` plus one docs commit), in 200 events (100 live, 100 with an End, most with nulls). Of 942,507 values, only `progress.windows` differs, as expected: 744 values, 1 here and absent on dev. This includes every reader, the link card and Discord text, 20 real Discord pictures and 20 real link card pictures (by hash), and the HTML of kill share, turnout, Movers, the pulse and its splits, compare's totals and pulse, and the `*` split. The comparison ignores the split's new wrapper `div`, which is not visible. It was repeated after the last source change.
- **Tests:** the new file is `window-notes.test.ts` (3 tests: items 3 and 4). `window-rules.test.ts` has 26 tests, including items 1, 2 and 5, and `window-gap.test.ts` has 24. There are more cases in the tests for the Discord text and picture, and in `lib/compute.test.ts`. On `6d5adef5`'s source, 14 of the 90 tests in these files fail, including items 1–4. The item 5 and real-0 tests pass there because that code was already right. A later test (a joiner's known gain) and some stricter cases were not run on it.
- **Broken on purpose:** 51 changes (items 1–5 and each note and flag a test can reach), each put back and checked by hash. 48 of these 51 were caught at first. The others were an alliance known per window instead of per event, one live reading counted as a known 0, and compare totals that counted an unknown alliance in the other event. Three changed tests now catch them. Three more were broken after that, and all were caught: compare's `noKills`, the "—" on the link card, and the Movers mark counting Start to End. No test covers the notes at the ledger, "Kills so far", the pulse, the standings, Kills by time, the alliance summary and member list, player history, "Through the event", compare's alliance, member, player and pulse views, the fight clock and merge page, or the alliance preview's text. These were checked in the app, not by a test that fails without them.
- **Cost:** 20 alliances × 100 members on PGlite, three runs per version, one at a time. `6d5adef5` → now, with the lowest and highest of the three run medians:

  | Two windows, ended | `6d5adef5` | Now |
  | --- | --- | --- |
  | Event page | 18 queries, 16,248 rows, 128–183 ms | 18 queries, 16,288 rows, 89–157 ms |
  | Alliance page detail | 5 queries, 404 rows, 6–9 ms | 5 queries, 406 rows, 4 ms |
  | Alliance history (one such event) | 4 queries, 244 rows, 4–5 ms | 4 queries, 446 rows, 4–7 ms |
  | Compare (the event with itself) | 11 queries, 8,250 rows, 62–81 ms | 11 queries, 8,330 rows, 59–80 ms |
  | Progress rows | 2 queries, 321 rows, 27–36 ms | 2 queries, 321 rows, 25–36 ms |

  There is no new query. History now reads the rosters between windows in its existing roster query (200 of the 202 extra rows). `unknownKills` returns a row for each alliance and window, instead of only the ones it corrects. Its check for joiners runs only when nobody in both of a window's lists has known kills at both. The test data never needs that check, so its cost was not measured. The configured-windows flag is a subquery in two existing selects. With one window, the queries and rows are the same and the times overlap. With two live windows, only history changed, by one row. These times are from PGlite under load, not Postgres or Neon. The proposed `memberGains` speed change is not here.
- **Pages:** a production build at 360, 640 and 1280 px, in light and dark, 29 views each (174 screenshots). None scrolls sideways, cuts a visible note or shows an unfilled placeholder. An automatic check found hits only in the notes inside closed `*` panels, which have no width. Looked at:
  - 360 px light and dark: ledger, open `*` split, summary, member list and its range, history, live page, fight clock, kill share, turnout, the pulse and its split, Kills by time, compare (all views, except that the mixed-event pulse was only seen in part), player history and "Through the event".
  - 360 px light only: Movers, the standings, an unknown alliance's summary and the French page. German was looked at in dark.
  - 640 px dark and 1280 px light: ledger with the open split, summary, member list, history, live page, player history and a compare page. Also turnout and part of kill share at 640 px, and kill share and the fight clock at 1280 px.
  - The bottom of "Through the event", which has its note, was measured but not looked at. The page-level 640 px light and 1280 px dark screenshots were measured but not looked at.
  - The Discord picture at 360 px, and three real link cards at about 335 px: with a label, with "—" and for one window. The link preview was read in English and German, and for one window.
  - Looking at the first set led to the "during the event" wording, compare's count of the alliances its kills leave out, and "—" on the link card. The first 360 px light set was only partly looked at again after the new wording.
- **Checks:** `pnpm vitest related --run` on the changed files passed (1,848 tests, 1 skipped). `pnpm check` passed on its first run (2,571 tests, 4 skipped, plus drift and i18n). After both, only this handoff changed. The **full e2e suite** ran locally (phone and wide, 139 tests, own ports and database, 2026-11-29 about 03:50 UTC, a Sunday): 126 passed, 11 were skipped by the suite's own phone or wide conditions, and 2 failed. Both failures are `public.spec.ts:140` (#962), one on phone and one on wide. Each expected "28 Nov · 40.7M" and got "28 Nov, 14:00 · 37.0M · event reading". That test was not changed.
- **Not checked:** production or real data, a real Discord message or a real link preview in Discord, other phones or browsers, the notes in the languages not listed above, the Postgres or Neon cost, the open split panel in other languages, and this branch merged with the other PRs

## Open issues

- **Item 1** (late admin re-runs, `app/api/snapshot/route.ts` and `lib/run.ts`) belongs to the #951 agent. It needs its own fix before 12/05, and this branch does not change those files.
- **#945 must keep this PR's `changeTo`, `memberGains` and `readings`.**
  - `changeTo` adds up each window's members. #945 adds up only the newest reading's members, so someone who leaves between windows loses their window 1 kills.
  - `memberGains` also has the null rule.
  - `readings` includes window 1's After, so the total between windows is window 1's result. #945's `movers.ts` merges without a conflict, but its `latestSamples` reads only samples. Between windows, member Movers so far would stop at window 1's last sample while the standings show its After. Use the same readings there, as `newestReadings` in `turnout.ts` does.
  - Movers so far needs the null rule too. Keep `windowedStart` with `delta` (or `knownKills`), and do not replace a null with 0. Its alliance Movers must use the standings' change.
  - `withLatest` has the same problem as `latestSamples`, and `memberGaps` must become `memberGap`, which keeps each window's kills.
  - In window 1, `withLatest` gives no `gaps`, so nulls would count as 0 again. For an event configured with several windows, it must give `gaps` in window 1 too, with no readings between windows in them.
  - It must also keep `pulseOf`, `noTotal` and turnout's `turnoutOf` with its window setting (`several`), and this round's null change, hidden shares and note. Its live views need the note too.
  - GitHub's version (`6094c1b7`) has conflicts in 27 files, including `docs/DESIGN.md`, which this PR does not change. Newer local commits were not checked.
- **PR C (feat/929-kills-calculation)** merges without a text conflict, but `scripts/kills-proof.sql` copies the old rules. `live`, `live_turnout` and `step` join windows, and other old rules in the two-window cases treat null as 0. `lib/kills-proof.test.ts` compares them with today's readers, and its two-window data has nulls. From reading the code, those cases are expected to fail after both merge; this was not run. Update the proof and its causes first. #936 has no text conflict. They were not tested together.
- **Partial figures:** a figure can still leave out a window. The note says so for the whole view, but no single figure is marked. D173 should show the windows separately.
- **Kill share: its numerator and denominator can be different people.** This is only reported; the calculation did not change.
  - **Kill share itself** uses the same people: each alliance's known gains, window by window, for members in both of the window's lists, divided by the sum of those gains.
  - **Might share** is everyone's might at the Start, over the alliances counted. So the gap and the ratio compare different people when someone joins, leaves or has unknown kills. With several windows, someone who joins between windows counts in the kills but not in the might. In a one-window event, someone who joins or leaves is also in only one of them, or in neither.
  - **The same row's "with kills" figure** (War turnout) counts members in both the Start and End lists with a known gain. Kill share also counts people who were only in one window's two lists. A member can therefore be in one figure and not the other.
- **Kill share's total line** says "All {n} alliances", where n is the number counted. The list under it names the ones left out. A one-window event with a stale alliance has the same wording. Kill share takes that list from the End's rows, so an alliance with no row at the End is not in it.
- **Server Kills by time:** "Alliances counted" counts alliances that were read, including one with no known gain. Its total is "—" only when no member has a known gain.
- **A total of null kills:** the stored total still counts null kills as 0, so an alliance whose kills are always null shows "Kills 0", with "—" as its change. It is a total, not a change, and is the same with one window.
- **Might** keeps its rules. A null might was not seen in the fixtures. In an alliance total it still counts as 0, so it could count the gap. In Movers, compare and player history, a null might still makes both changes "—", but the member list still shows the kills.
- When no alliance has a known change, the pulse is replaced by the line that names them, so valid 15-minute bars are hidden too.
- `killsRange.gap` says a reading "is missing". It is also used when the reading between windows failed or was stale, as in Kills by time.
- Kills by time's line for members not counted says they left or joined, also when their kills are unknown, as on dev.
- **Seen in the private Me page's code, not changed:** its kills thanks line is for KvKs only and follows the known-kills rule. It has no note. The review's list did not include it.
- "Through the event" does not show the step from a window's last sample to its After. While the event runs, someone who switched alliances between windows reads "no reading" in window 2, as on dev.

## Next

- Merge after the review, then release it before Origin of Chaos on 2026-12-05, with a patch note and the fix for item 1. During the event, compare the live figures with the stored readings.
- Update PR C's proof, then resolve #945 as above.
- **Not in this PR** (the coordinator's list):
  - Wrong or missing `event_windows` rows edited by hand. The safest rule would also use any stored reading after window 1.
  - An alliance that fails at the Start and in every sample is not listed as left out. One whose last reading is window 1's After has a partial total.
  - Four lower-risk breaks still have no tests: the Movers mark (now covered by the `*` test), the Me thanks line, the middle of three windows (checked by the model only), and hiding the pulse when nobody has a total.
  - The hour labels that overlap at 360 px on the fight clock and compare strips. The coordinator is handling these.
  - The one-window share error (the reviewer's S2). The coordinator is opening its own issue. One-window shares did not change here.
  - The small `memberGains` query change, about 5% faster. The reviewer found the real query about 12% slower than dev, which does not block this PR.
- Other follow-ups: marks on single figures (D173), might with a null, and the kill share, Kills by time and `KVK_REASON_ON` points. For the last one, limit `scheduledEventKills` to KvKs or add up its windows before turning it on.

What was missing from the task prompt? Whether a member's figure should say that one of its windows is unknown.

PR: https://github.com/daniro-san/LAPTracker/pull/957
