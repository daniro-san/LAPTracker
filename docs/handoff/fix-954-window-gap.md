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

**After the final review (of `455381f9`), with dev merged at `a568605e` (`d4c27065`).** Each was reproduced first, and its test fails on `d4c27065`:

| Item | Before (invented data) | Now |
| --- | --- | --- |
| 1. "Every fight" | A range across two windows said "Kills gained count every fight in the chosen range", and "Through the event" said the same of its time | Neither shows: `allFights` in any range of these events, `throughNote` once the player's readings are in a second window. No string changed |
| 2. Members with no figure | "2 not counted: they left or joined" and "Not in both reads", when their kills were unknown | "No data (2)" on both pages, and "No data" as the list's title |
| 3. "Alliances counted" | 2, one of them with nobody ranked | 1, then "Alliances with missing or unknown figures, not counted here: [T1]". `KillsRange.alliances` did not change |
| 4. Kill share | 5 fighters who moved between windows changed the gap by 3.6 points, and K1 said "All 2 alliances" of 3, with none listed as left out | `whoCarried` is null. Once there is an End and the flag is on, its place has the title and one new sentence. An old `?from=kill_share` link has no arrival line. These events are out of `earlierRatios`, before its limit of 12. The section's code for several windows is gone, so `WhoCarried.tsx` is dev's |
| 5. Interval split | Alliance 1 failed at the Start: "2 of 2 alliances counted" beside its name. Read with unknown kills: "No update at both times" | "2 of 3". Every alliance left out is in one list, under `ledger.noTotal`. The pulse's readout says "{n} of {total} alliances counted", because one that was read can be left out |
| 6. Compare | Of 5 alliances, 3 have a total in both events and one of these has unknown kills: "not counted here: 1" | "not counted here: 3" (5 − 3 = 2 with no total in both, plus the 1). The 1 is always one of the 3 with a total, so an alliance with no total and unknown kills counts once. The kills are of 2 alliances |
| 7. Left-out lists | Failed at the Start and at every sample (`trust` S5): not listed | Listed on the live and final pages, the pulse, split, fight clock and compare pulse, from the event's fixed list. When no row has it, the live page uses the fight clock's name, not its id |
| 8. Day by day | Start 200K kills, End 2.40M: the End line said +2.20M | The End line has its totals and the windows note, with no change. See D60 for the other lines |

- **Item 7, lists:** the list comes from `eventAllianceIds`, on the first progress row only, when several windows are configured. Alliances that were read but are not in the list are still included. An event with no list yet only uses the alliances read, so nothing is guessed. Every run that starts an event's Start sets its list, so an older event has one. An event with one window, old or new, does not read it. The public API has no list and no `several` (checked on both kinds of event).
- **Item 8, other lines:** a line compared with the event's Start has no change either. That is a daily update between the windows (+300K, which has window 1 and part of the gap), or the next reading of a player with no usable End (+2.25M, the whole gap). Beside the Start, each reads as the event's result. The note shows once for an event's lines that follow each other. These keep their change because it has no gap: the Start line, the reading after the End, and the first daily update after it. A daily update compared with another daily update also keeps its change. It can have part of a gap, but no event reading is in it. A daily update inside window 1 has no gap, but is hidden too, because the line does not know the windows' times. The event is found from its configured windows (`several` on the player's rows), so also without the player's End. The change is not rendered at all, so no accessible name, text version or link has it. The growth card and link card show no change between these readings as an event's result.
- **Where kill share was checked:** its only public uses are the event page's section, the ratio range, the link to the member list and the arrival line. No link card, Discord text or picture uses it.

### The note and where it is

`WindowsNote` shows `killsRange.windows`: "Changes in Might and Kills during the event count only inside its windows. Unknown kills are left out, so totals may be incomplete." It must always be true. It says "changes", not "kills gained", because an alliance's total also has the kills that joiners brought. It says "during the event" because histories and the ledger can also show the change since the previous event, which is not limited to the windows.

- **Event page:** above the ledger (once it has an End), under "Kills so far", in the pulse and its interval split, above the standings, under the Movers title (alliances and members), above the Kills by time totals (every range) and in War turnout (so far and at the End). Kill share has its own sentence instead.
- **Alliance page:** inside the summary, under the Movers title, above the member list, or instead at its Kills by time picker for a range other than Start to End.
- **`*` split:** in the open panel, under "Without them".
- **Histories:** inside each affected event's card, for alliances and players.
- **Day by day:** under the totals of a line with no change, once for an event's lines that follow each other.
- **"Through the event":** under its list, in place of the old text.
- **Compare:** under the "All alliances" title, above the alliance cards, the members and the player card, and for each affected event in the pulse. The first four name the event when only one of the two has several windows.
- **Other pages:** each affected event on the fight clock, and each alliance's turnout on the merge page.
- **Outside the pages:** the alliance link preview's text, in the page's language, and the Discord text when it has turnout or gains. The event and player link previews have no kills change, so they have no note.
- **Pictures:** "Known kills only" (`discord.image.knownKills`, English only, D48) is over Kills ▲ and over turnout in the Discord picture, which is 22 px taller for each label. On the alliance link card, it is under the kills change. At phone size it is as large as the change above it, so no figure was removed.

Where the flag comes from: the event page, compare, the pulse, the fight clock, live turnout, Kills by time, the player's history and Day by day, the Discord text and picture's kills, and the link card picture use the configured windows. The alliance page and its link preview, its history and turnout at the End use the End's window, which is above 1 only with several windows. `several` is absent with one window, and the public API removes it.

### Text in every language

Compared with dev: `killsRange.windows` changed and no longer has `{n}`, `ledger.noTotal` (`{list}`) is new, and `ledger.carriedWindows` is new, with no placeholder. "Known kills only" is new and English only.

From the translation review, this round applies its 8 must-fixes: `windows` in th, zh-CN, ru and ko, and `noTotal` in ru, uk, es and sv. It also applies all 5 optional changes: `windows` in de, id and ja, and `noTotal` in de and ko. The English of both did not change. `carriedWindows` was translated in this session with each file's own words. **No fluent speaker has checked any of these texts.** The coordinator is having the new sentence and the changed rows checked separately.

| Language | `killsRange.windows` | `ledger.noTotal` | `ledger.carriedWindows` (new) |
| --- | --- | --- | --- |
| en | Changes in Might and Kills during the event count only inside its windows. Unknown kills are left out, so totals may be incomplete. | Alliances with missing or unknown figures, not counted here: {list} | Kill share isn't shown for events with several windows, because members can move between them. |
| de | Änderungen bei Might und Kills während des Events zählen nur innerhalb der Event-Fenster. Unbekannte Kills werden nicht gezählt, daher können die Summen unvollständig sein. | Allianzen mit fehlenden oder unbekannten Zahlen, hier nicht gezählt: {list} | Der Kills-Anteil wird bei Events mit mehreren Event-Fenstern nicht angezeigt, weil Members dazwischen die Allianz wechseln können. |
| es | Los cambios de Might y Kills durante el evento solo cuentan dentro de las ventanas del evento. Los Kills desconocidos no se cuentan, así que los totales pueden estar incompletos. | Alianzas con cifras que faltan o se desconocen, no contadas aquí: {list} | La parte de Kills no se muestra en eventos con varias ventanas, porque los miembros pueden cambiar de alianza entre ellas. |
| fr | Les évolutions de Might et de Kills pendant l’événement ne comptent que dans les fenêtres de l’événement. Les Kills inconnus ne sont pas comptés, donc les totaux peuvent être incomplets. | Alliances aux chiffres manquants ou inconnus, non comptées ici : {list} | La part des Kills n’est pas affichée pour les événements à plusieurs fenêtres, car les membres peuvent changer d’alliance entre elles. |
| id | Perubahan Might dan Kills selama event hanya dihitung di dalam setiap jendela event. Kills yang tidak diketahui tidak dihitung, jadi totalnya mungkin tidak lengkap. | Aliansi dengan angka yang tidak ada atau tidak diketahui, tidak dihitung di sini: {list} | Bagian Kills tidak ditampilkan untuk event dengan beberapa jendela, karena anggota bisa pindah aliansi di antaranya. |
| it | Le variazioni di Might e Kills durante l’evento contano solo all’interno delle finestre dell’evento. Le Kills sconosciute non vengono conteggiate, quindi i totali possono essere incompleti. | Alleanze con numeri mancanti o sconosciuti, non conteggiate qui: {list} | La quota Kills non viene mostrata per gli eventi con più finestre, perché tra l’una e l’altra i membri possono cambiare alleanza. |
| ja | イベント中の Might と Kills の変化は、各イベント区間内の分だけを数えます。不明な Kills は数えないため、合計が不完全な場合があります。 | 数字がないか不明のため、ここでは集計外の同盟：{list} | イベント区間が複数あるイベントでは、区間のあいだにメンバーが同盟を移れるため、Kills の割合は表示しません。 |
| ko | 이벤트 중 전투력과 처치의 변화는 각 이벤트 구간 안에서만 집계해요. 처치 수가 미상이면 집계하지 않으므로 합계가 완전하지 않을 수 있어요. | 숫자가 없거나 미상이라 여기 집계에서 뺀 연맹: {list} | 구간이 여러 개인 이벤트에서는 멤버가 구간 사이에 연맹을 옮길 수 있어서 처치 몫을 표시하지 않아요. |
| nl | Verschillen in Might en Kills tijdens het event tellen alleen binnen de eventvensters. Onbekende Kills tellen niet mee, dus totalen kunnen onvolledig zijn. | Allianties met ontbrekende of onbekende cijfers, hier niet meegeteld: {list} | Het aandeel Kills wordt niet getoond bij events met meerdere eventvensters, omdat leden daartussen van alliantie kunnen wisselen. |
| pl | Zmiany Might i Kills podczas wydarzenia liczą się tylko w oknach wydarzenia. Nieznane Kills nie są liczone, więc sumy mogą być niepełne. | Sojusze z brakującymi lub nieznanymi liczbami, tu niewliczone: {list} | Udział w Kills nie jest pokazywany dla wydarzeń z kilkoma oknami, bo członkowie mogą między nimi zmienić sojusz. |
| pt-BR | As mudanças de Might e Kills durante o evento só contam dentro das janelas do evento. Kills desconhecidos não são contados, então os totais podem estar incompletos. | Alianças com números ausentes ou desconhecidos, não contadas aqui: {list} | A fatia de kills não aparece em eventos com mais de uma janela, porque os membros podem mudar de aliança entre elas. |
| ru | Изменения мощи и убийств за событие учитываются только внутри окон события. Если число убийств неизвестно, оно не учитывается, поэтому итоги могут быть неполными. | Здесь не учтены альянсы с недостающими или неизвестными данными: {list} | Доля убийств не показывается для событий с несколькими окнами, потому что между ними участники могут сменить альянс. |
| sv | Förändringar av Might och Kills under eventet räknas bara inom eventfönstren. Okända Kills räknas inte, så summorna kan vara ofullständiga. | Allianser med siffror som saknas eller är okända räknas inte här: {list} | Kills-andelen visas inte för event med flera eventfönster, eftersom medlemmar kan byta allians mellan dem. |
| th | การเปลี่ยนแปลงของ Might และ Kills ระหว่างกิจกรรมนับเฉพาะภายในแต่ละช่วงของกิจกรรม ไม่นับ Kills ที่ไม่ทราบ ยอดรวมจึงอาจไม่ครบ | พันธมิตรที่ตัวเลขขาดหายหรือไม่ทราบ ไม่นับที่นี่: {list} | ไม่แสดงสัดส่วน Kills สำหรับกิจกรรมที่มีหลายช่วง เพราะสมาชิกอาจย้ายพันธมิตรระหว่างช่วงได้ |
| tr | Etkinlik sırasındaki Might ve Kills değişimleri yalnızca etkinlik pencereleri içinde sayılır. Bilinmeyen Kills sayılmaz, bu yüzden toplamlar eksik olabilir. | Rakamları eksik veya bilinmeyen, burada sayılmayan ittifaklar: {list} | Birden fazla penceresi olan etkinliklerde Kills payı gösterilmez, çünkü üyeler pencereler arasında ittifak değiştirebilir. |
| uk | Зміни Might і Kills під час події враховуються лише в межах вікон події. Невідомі Kills не враховуються, тож підсумки можуть бути неповними. | Тут не враховано альянси з відсутніми або невідомими цифрами: {list} | Частка Kills не показується для подій із кількома вікнами, бо між ними учасники можуть змінити альянс. |
| vi | Thay đổi về Lực Chiến và Tiêu diệt trong sự kiện chỉ tính trong các cửa sổ sự kiện. Số tiêu diệt chưa rõ không được tính, nên tổng có thể chưa đầy đủ. | Liên minh có số liệu bị thiếu hoặc chưa rõ, không tính ở đây: {list} | Không hiển thị phần tiêu diệt cho sự kiện có nhiều cửa sổ sự kiện, vì thành viên có thể đổi liên minh giữa các cửa sổ. |
| zh-CN | 活动期间 Might 和 Kills 的变化，只计入各活动时段之内的部分。未知的 Kills 不计入，因此合计可能不完整。 | 数字缺失或未知、此处未计入的联盟：{list} | 有多个活动时段的活动不显示 Kills 占比，因为成员可能在时段之间更换联盟。 |

### Every reader and where its total comes from

| Readers | Source | Null rule now |
| --- | --- | --- |
| Ledger, event link card, alliance Movers, compare's alliances, the End's Discord text and picture | `getEventDetail`, stored totals through `windowedStart` | `unknownKills` corrects the totals of the rows between windows, or makes them null when nobody in the alliance has a known gain; they are used only for changes and never shown |
| Alliance summary and its link card | `getAllianceDetail`, the same way | the same |
| Alliance history | `allianceHistory`, the same way | the same |
| Member Movers, compare's members, compare one player, player history, Me's kills thanks | `windowedStart`, which keeps each window's kills in `windowKills` | `delta`, with `knownKills` (Me calls `knownKills` itself; KvKs only) |
| Member list (± Kills and its order), War turnout (so far, End, Discord text and picture), Kills by time | each member's kills at each window's readings | `knownKills`, with a window's readings from `memberGap` (the list and turnout) or `innerKills` (Kills by time) |
| Live standings, kills total, pulse, fight clock, compare pulse | `memberGains` and `pulseOf` | in SQL, when `event_windows` has several rows |
| Kill share vs might share | none with several windows | `stayedGains` keeps its rule, but these events do not use it |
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
- The coordinator decided the eight items of the final review. These choices were made here:
  - **The ratio's range.** No range that exists now changes (the coordinator asked for proof before this change). Only earlier events are read. Migration 0080 gave every event one window, and nothing updates or deletes `event_windows`. An event that exists can only get window 1. Only the tick creates events with several windows, for an Origin of Chaos week: the first is 2026-12-05 at 02:10 UTC, and its row is created the day before. Manual rounds have one window, and rehearsals are not in `chainEvent`. So only ranges after that event can differ. The test adds an event with several windows after 12 others: their ranges stay the same, and a later event still reads those 12. Rows changed by hand in production could not be checked.
  - "No data (2)" uses brackets, so no language needs its own space or colon.
  - In Kills by time, a member counts in their alliance at the later reading. An alliance whose own kills are unknown can therefore count, through someone who joined it between the windows with a known gain.
- The coordinator decided the five items of the second review. These choices were made here:
  - A live interval with no known gain, for any alliance left in it, uses the existing "No reading".
  - Whole-server Kills by time shows "—" only when no member has a known gain.
  - Compare's kills totals and their percent base use only the alliances whose kills change is known in both events. The might totals did not change.
  - The merge page's turnout also has the note, because it is the same figure.
  - On the alliance link card, "—" for an unknown kills change shows only when the might change is known.

## Deviations

- The `*` split, the plain `*` and Movers' percent are figures at the End. They were wrong for the same reason, so they are fixed here.
- The texts were translated in this session, following the translator's rules, and then stamped. The skill uses one agent per language; none was started.
- `lib/compute.test.ts`, a D160 property test: the old test said that unknown kills in any window make the whole change null. The D15 amendment replaces that rule, so the test now checks the new one (with no known kills, might stays and kills are null; with one window, there is still no change), with two fixed examples, worked out without `knownKills`, on the same random inputs.

## Verified

Everything below was run on **`0fbd9cde`**, the last commit that changes code, unless it says otherwise, and with invented data only. Only this handoff changed after it. Earlier rounds' checks are in this file's history (`455381f9` and `6d5adef5`). The heavy jobs ran one at a time in the shared queues.

- **Reproduced:** on `d4c27065`, 14 of the 70 tests in the changed test files failed, one or more for each item, for the reason the item gives. The tests for the reviewer's breaks passed there, because that code was already right. The reviewer's `splitwords`, `limits` and `spread` showed items 3–5 there too. The stricter totals check and the live page's name came later.
- **Reviewer's cases** (copies; their files did not change):
  - `cases`, `trace` and `agree` (48 events, live against final, no mismatches) are exactly the same as their saved results on `455381f9`.
  - `trust`, against theirs: kill share is gone from every event with several windows (item 4), and S5 now lists the alliance that failed at the Start and every sample (item 7). Nothing else changed, and no one-window case changed.
  - `limits` and `splitwords`, against `d4c27065`: kill share is gone with several windows (item 4), and only split text of these events changed (item 5). `spread` stops, because it reads kill share rows that these events no longer have.
- **Model:** the reviewer's model, in a copy with two changes: left-out lists come from the event's list, and these events have no kill share. 300 live and 300 final events (2–4 windows), no differences. It checks 745 standings, 928 pulse parts, 260 "not counted" lists, 899 ledger rows, 765 splits, 2,881 member changes, 9,775 "Through the event" steps, 571 `left` counts, 973 Kills by time members and 504 End turnouts. All 300 final events have no kill share, no share shows in the pulse or the fight clock, and no unknown value became 0. Only 1 live event had an alliance that no reading had, so item 7 relies on its own test and `trust` S5. In 7 live events, the bars add up to more than the total, which is why shares are hidden.
- **One window:** against a separate copy of dev at `a568605e`, in 220 events (110 live, 110 with an End, two thirds with nulls). Of 1,058,425 values, only `progress.windows` differs, as expected: 821 values, 1 here and absent on dev. It compares every reader, the API's real response with its status and cache header, the Discord text, 22 Discord pictures and 22 link card pictures (by hash), and link card text. It also compares the HTML of the whole event page (without the shared header and footer), Kills by time (event page and member list), member lists with and without arrival lines, both histories, compare's cards, totals and pulse, the pulse and its splits, Day by day and "Through the event". The `*` panel's wrapper is folded back first; see Pages for its own check. The rest of the player, compare and fight clock pages, and the alliance page outside these parts, was not compared as whole pages.
- **Tests:** `window-views.test.ts` is new (16: items 1–8). `window-rules.test.ts` has 30, 4 of them new for the joiner checks and a fresh reading with no members. There are also tests in `carried`, `run-notify-turnout`, the API route and `windows`.
- **Broken on purpose:** 35 different rules, each with only its own tests: the reviewer's 8, at least one per item, and the live page's name. Every one was caught, for its own reason, and every file was put back with its hash checked. 34 were broken on the source of `53bbf7be`, and one of these twice, because its check that Day by day keeps every total was made stricter. The last one, and the one for the event's list again, were broken on `0fbd9cde`'s source, just before its commit. The player page's line that gives Day by day its events has no test that fails without it. It was checked on the pages.
- **Cost:** `d4c27065` → `0fbd9cde`, 20 alliances × 100 members on PGlite, three runs of each version in turn, holding both queues. It ran right after the e2e suite, so the load average was still falling (25 → 16). The same test on `ebd68cda` at a load of 2.6–2.7 gave the same counts and similar times. Lowest and highest of the three run medians:

  | | Before | Now |
  | --- | --- | --- |
  | Progress rows, two windows, ended | 2 queries, 321 rows, 23 ms | 3 queries, 322 rows, 23 ms |
  | Progress rows, two windows, live | 2 queries, 320 rows, 22–23 ms | 3 queries, 321 rows, 23–27 ms |
  | Event page, two windows, ended | 18 queries, 16,288 rows, 81–82 ms | 16 queries, 16,268 rows, 77–78 ms |
  | Player history, two windows, ended | 3 queries, 6 rows, 1 ms | 3 queries, 6 rows, 1 ms |

  The one new query reads one row: the event's list, only with several windows and on a cache miss. Kill share's queries no longer run for these events. Player history and the ratio's range each have one more subquery on `event_windows`, also for events with one window. Every one-window count is the same. In this run, the one-window times overlap. On `ebd68cda`, they matched too, except one event page run (44–57 ms against 44–45 ms). A range over 12 earlier events was not timed. When a name is missing, the live page also uses a cached read that the fight clock uses (two queries on a miss). Its cost was not measured. None of this was measured on Postgres or Neon.
- **Pages:** the e2e suite's own production build, only served (with its placeholder settings, a local database and four alliances): 26 views at 360, 640 and 1280 px, light and dark, EN, PT-BR and FR (468 screenshots). Automatic checks flagged none: each page loaded with its section, with no sideways scroll, cut visible note, unfilled placeholder, "undefined", page error, note on a one-window event, or missing note on an event with several windows. The data has an alliance that the Start and every sample lack, one read with unknown kills, one with no known gain, daily updates around and between the windows, and players with no End.
  - **Looked at:** at 360 px light in EN, the ledger, a Kills by time range (event page and member list), turnout and kill share, the pulse's split, Day by day with and without the player's End, compare, the live page and its split, the fight clock, "Through the event", and the one-window kill share and Kills by time. At 360 px dark, kill share, Kills by time, Day by day, the split and compare in FR and PT-BR, the live page in FR, a member range in PT-BR, and the open `*` panel and player history in EN. At 360 px light, the alliance history in FR and turnout in PT-BR. At 640 px, the live split (EN, dark), Kills by time (PT-BR, light) and Day by day with no End (FR, dark). At 1280 px, Day by day (EN, light), kill share (FR, dark) and compare (PT-BR, light). The other screenshots were only checked automatically. No page that was looked at contradicts the note.
  - **Pictures and text outside the pages:** three real link cards (with the label, with "—", and one window), the link previews in EN, PT-BR and FR and for one window, and the API's keys for both kinds of event (no `several`, no list). The Discord picture was drawn on `ebd68cda`. `0fbd9cde` does not change its code.
  - **The `*` panel's wrapper**, one window: the open panel as built, then changed in the browser back to dev's markup. Pixels, text and accessibility tree are the same in all 6 cases (3 widths, light and dark). In the first run, text and accessibility tree matched in all 6 and pixels in 4. In the other 2, two screenshots of the unchanged page already differed, so they were not evidence. The second run waited until the page stopped changing, and its control was stable in all 6.
  - **Runs not used:** the first page run was on `ebd68cda`. Its language header was ignored, so its PT-BR and FR screenshots were in English, and its one-window event had no `*` panel. It did show the live page's id problem, fixed in `0fbd9cde`. One page job and one model job were cancelled while they waited in the queue, before they started.
  - **Seen, not changed:** in FR and PT-BR, "No reading since …" ends with two full stops after a short date. "{n} of {total} alliances counted" has no singular in FR. The hour labels still overlap at 360 px.
- **Checks:** `pnpm vitest related --run` on the 111 changed files passed (1,881 tests, 1 skipped), in a separate copy. `pnpm check` passed (2,604 tests, 4 skipped, plus drift and i18n). The **full e2e suite, phone and wide**, passed: 128 passed, 11 skipped by the suite's own rules, and 0 failed, including `public.spec.ts:140` on both. Each was run once on this commit, with no retry, and nothing timed out. `pnpm check` and e2e had also passed on their only run on `ebd68cda`.
- **Not checked:** production or real data, a real message or link preview in Discord, other phones or browsers, the new texts by a fluent speaker, page screenshots in other languages, and this branch merged with the other PRs.

## Open issues

- **Item 1** (late admin re-runs, `app/api/snapshot/route.ts` and `lib/run.ts`) belongs to the #951 agent. It needs its own fix before 12/05, and this branch does not change those files.
- **#945 must keep this PR's `changeTo`, `memberGains` and `readings`.**
  - `changeTo` adds up each window's members. #945 adds up only the newest reading's members, so someone who leaves between windows loses their window 1 kills.
  - `memberGains` also has the null rule.
  - `readings` includes window 1's After, so the total between windows is window 1's result. #945's `movers.ts` merges without a conflict, but its `latestSamples` reads only samples. Between windows, member Movers so far would stop at window 1's last sample while the standings show its After. Use the same readings there, as `newestReadings` in `turnout.ts` does.
  - Movers so far needs the null rule too. Keep `windowedStart` with `delta` (or `knownKills`), and do not replace a null with 0. Its alliance Movers must use the standings' change.
  - `withLatest` has the same problem as `latestSamples`, and `memberGaps` must become `memberGap`, which keeps each window's kills.
  - In window 1, `withLatest` gives no `gaps`, so nulls would count as 0 again. For an event configured with several windows, it must give `gaps` in window 1 too, with no readings between windows in them.
  - It must also keep `pulseOf`, `noTotal` and turnout's `turnoutOf` with its window setting (`several`), the null change, the hidden shares and the note. Its live views need the note too.
  - It must also follow the final review's fixes: no "every fight" text, "No data" for members with no figure, only counted alliances in Kills by time, no kill share with several windows, the split's and compare's counts, left-out lists from the event's list (`ProgressRow.listed`, also when a view gets its rows another way), and no gap in Day by day.
  - GitHub's version (`6094c1b7`) has conflicts in 27 files, including `docs/DESIGN.md`, which this PR does not change. Newer local commits were not checked.
- **PR C (feat/929-kills-calculation, `2d7e4862`)** no longer copies the old rules in its proof, which is being updated now. It was not run with this branch. #936 (`df4c5251`) had no text conflict when last checked, at `845d222c`. They were not tested together.
- **#970** conflicts with this branch in `lib/notify.ts`, `lib/queries/events.ts`, `lib/run-notify.ts` and D160, as the reviewer found at `455381f9`; this was not checked again here. Keep both sides in the code, and combine D160's text.
- **Partial figures:** a figure can still leave out a window. The note says so for the whole view, but no single figure is marked. D173 should show the windows separately.
- **Kill share with one window** has the same limit, on a smaller scale. Its gains are from members in both the Start and the End lists, but might share uses everyone at the Start, so someone who joins or leaves is in only one of them, or in neither. It did not change here.
- **A total of null kills:** the stored total still counts null kills as 0, so an alliance whose kills are always null shows "Kills 0", with "—" as its change. It is a total, not a change, and is the same with one window.
- **Might** keeps its rules. A null might was not seen in the fixtures. In an alliance total it still counts as 0, so it could count the gap. In Movers, compare and player history, a null might still makes both changes "—", but the member list still shows the kills.
- When no alliance has a known change, the pulse is replaced by the line that names them, so valid 15-minute bars are hidden too.
- `killsRange.gap` says a reading "is missing". It is also used when the reading between windows failed or was stale, as in Kills by time.
- With one window, an interval's split can say "3 of 2 alliances counted" when an alliance is missing only from the Start, as on dev.
- **Seen in the private Me page's code, not changed:** its kills thanks line is for KvKs only and follows the known-kills rule. It has no note. The review's list did not include it.
- "Through the event" does not show the step from a window's last sample to its After. While the event runs, someone who switched alliances between windows reads "no reading" in window 2, as on dev.

## Next

- Merge after the review, then release it before Origin of Chaos on 2026-12-05, with a patch note and the fix for item 1. During the event, compare the live figures with the stored readings.
- Update PR C's proof, then resolve #945 as above.
- **Not in this PR** (the coordinator's list):
  - Wrong or missing `event_windows` rows edited by hand. The safest rule would also use any stored reading after window 1.
  - An alliance whose last reading is window 1's After has a partial total. (One that fails at the Start and in every sample is now listed.)
  - Four lower-risk breaks still have no tests: the Movers mark (now covered by the `*` test), the Me thanks line, the middle of three windows (checked by the model only), and hiding the pulse when nobody has a total.
  - The hour labels that overlap at 360 px on the fight clock and compare strips. The coordinator is handling these.
  - The one-window share error (the reviewer's S2). The coordinator is opening its own issue. One-window shares did not change here.
  - The small `memberGains` query change, about 5% faster. The reviewer found the real query about 12% slower than dev, which does not block this PR.
- **The final review's follow-ups:**
  - Tests for compare's percentage base, the places for unknown changes in the standings, the link card route's label and the standings' note.
  - Clearer reasons than "No reading" for an interval whose kills are unknown, and than "missing" in `killsRange.gap`.
  - War turnout does not list the alliances it leaves out.
  - Alliance history (`/alliances/[unionId]/history`) still counts the time between windows. Its cards show the date they compare with.
  - Lifetime totals show 0 when all kills are unknown. Dev does this too, so it belongs with D15 and D173.
- Other follow-ups: marks on single figures (D173), might with a null, and `KVK_REASON_ON` (limit `scheduledEventKills` to KvKs or add up its windows before turning it on).

What was missing from the task prompt? Whether a member's figure should say that one of its windows is unknown.

PR: https://github.com/daniro-san/LAPTracker/pull/957
