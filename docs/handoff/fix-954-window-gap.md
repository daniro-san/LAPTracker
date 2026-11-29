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
| 2. Members with no figure | "2 not counted: they left or joined" and "Not in both reads", when their kills were unknown | "Not counted (2)" on both pages, and "Not counted" as the list's title (it first said "No data", see below) |
| 3. "Alliances counted" | 2, one of them with nobody ranked | 1, then "Alliances with missing or unknown figures, not counted here: [T1]". `KillsRange.alliances` did not change |
| 4. Kill share | 5 fighters who moved between windows changed the gap by 3.6 points, and K1 said "All 2 alliances" of 3, with none listed as left out | `whoCarried` is null. Once there is an End and the flag is on, its place has the title and one new sentence. An old `?from=kill_share` link has no arrival line. These events are out of `earlierRatios`, before its limit of 12. The section's code for several windows is gone, so `WhoCarried.tsx` is dev's |
| 5. Interval split | Alliance 1 failed at the Start: "2 of 2 alliances counted" beside its name. Read with unknown kills: "No update at both times" | "2 of 3". Every alliance left out is in one list, under `ledger.noTotal`. The pulse's readout says "{n} of {total} alliances counted", because one that was read can be left out |
| 6. Compare | Of 5 alliances, 3 have a total in both events and one of these has unknown kills: "not counted here: 1" | "not counted here: 3" (5 − 3 = 2 with no total in both, plus the 1). The 1 is always one of the 3 with a total, so an alliance with no total and unknown kills counts once. The kills are of 2 alliances |
| 7. Left-out lists | Failed at the Start and at every sample (`trust` S5): not listed | Listed on the live and final pages, the pulse, split, fight clock and compare pulse, from the event's fixed list. When no row has it, the live page uses the fight clock's name, not its id |
| 8. Day by day | Start 200K kills, End 2.40M: the End line said +2.20M | The End line has its totals and the windows note, with no change. See D60 for the other lines |

- **Item 7, lists:** the list comes from `eventAllianceIds`, on the first progress row only, when several windows are configured. Alliances that were read but are not in the list are still included. An event with no list yet only uses the alliances read, so nothing is guessed. Every run that starts an event's Start sets its list, so an older event has one. An event with one window, old or new, does not read it. The public API has no list and no `several` (checked on both kinds of event).
- **Item 8, other lines** (the rule after the review of `9fc811b4`; D60 has all of it): a line has no change only when it is the event's own End with an earlier reading, or a **daily update** compared with the event's Start. That is a daily update between the windows (+300K, which has window 1 and part of the gap), or the next daily update of a player with no usable End (+2.25M, the whole gap). Beside the Start, each reads as the event's result. A daily update inside window 1 has no gap, but is hidden too, because the line does not know the windows' times. The note shows once for an event's lines that follow each other. Every other line keeps its change, with no note. **It can still include part of a gap, or all of it**, because it is everything between its two readings: another event's Start or End since this event's Start (the whole gap), an event's Start or a one-window event's End since a daily update read in an earlier gap, the first reading after an End (part of the next event's gap, never its own), and one daily update compared with another. They are ordinary dated changes, and no text calls them an event's result. A first reading says only that there is nothing to compare. The event is found from its configured windows (`several` on the player's rows), so also without the player's End. The change is not rendered at all, so no accessible name, text version or link has it. The growth card and link card show no change between these readings as an event's result.

**After the review of `5de82b58`:**

| Item | Before (invented data) | Now |
| --- | --- | --- |
| Alliance's member history | End and Start-compared cards ranked members by changes with the gap. Each member gained 77 kills in the event. The End's card said 1,077 (against the Start), 577 (against a daily update in the gap) or 1,082 (against an older update). A daily card against the Start said 500, or 1,100 with no End | The ranked changes are gone and the windows note shows. Who joined, left and changed name stays. See below |
| Kill share's sentence | "because members can move between them" | "because members can change alliances between windows." The 17 translations already said this, so only their stamps changed |
| "No data" | False for members whose readings and kills are known | "Not counted" (`killsRange.left`), with no reason, with several windows only. `fresh.missing` did not change, and one window keeps its texts |
| D83 | Said that only the tick creates events with several windows | Also `POST /api/snapshot`. See Decisions |
| D60 | Said that a Start line and the reading after an End never have a gap | They can have part of another event's gap. The same correction is above, under item 8 |

**After the review of `9fc811b4`:**

| Item | Before (invented data) | Now |
| --- | --- | --- |
| Another event's lines and cards | When the last reading was a two-window event's Start, a one-window event's Start or End had no change and said that the event has several windows. On the player page it was already so at `5de82b58` | They are as on dev: +1,234 on the Start and +1,241 on the End, with no note, flag or API field. This is also true for another two-window event's Start, but not its own End |
| An alliance's first End | Its card had the windows note and the flag, with nothing to compare | Only "First reading: nothing to compare yet." The player's first line already did this and has a test now |
| Kills filter | Left out the cards with hidden changes, and a note for the whole page could be above cards that can include a gap | Lists them, and each shows its own note when opened. `killsHidden`, the note and its component are gone. The page is as at `5de82b58`, except that it uses `entryOf` |
| D83 | Did not have the weekly check | Has the reviewer's text. See Decisions |
| Translations | ko 미집계, sv Räknas inte | ko 집계 제외, sv Inte räknade. The English and the stamps did not change. The translation review found nothing that must change. The other options wait for fluent speakers |

- **The member history rule** is Day by day's: no changes on an event's own End card, when there is an earlier reading, or on a **daily update's** card compared with its Start. `card()` empties `changed` before the filters and the API use it, and uses the configured windows. Kills lists every such card. Joined, Left and Renamed did not change. On a card with hidden changes, neither the head nor the contents say "No member changes." Every other card, with the cards of one-window events and first readings, has no new field or prop. Both the page's flag and the response's are kept for the cards that hide changes. They follow the readings, not whether someone's totals changed, because the windows and the gap can cancel out.
- **Kills:** when no card matches, the page says "Nothing of this kind on this page.", as before. An older page (`?before=`) has the same filter.
- **Cached data.** The first page's cache key has the build's id, older pages are not cached, and a card's API response can be in the CDN for 5 minutes (`s-maxage=300`, with no build id in its address). Whether Vercel keeps it after a release was not tested. The page's own flag hides an old response's changes. The API has the same optional field (`spansWindows`), and the card uses either. A late Start can change what a card is compared with after its page was made, and the card would then get an empty list without a flag. No cache key or time changed, and none was found to be needed. The card is the only user of the API in the repo.
- **Limits, not fixed:** a page open since before the release runs the old code, and can say "No member changes." when it gets a new response. A rollback shows the changes again. A release before the event's first reading avoids the first for pages opened after the release, not the second.
- **"Not counted" was checked against the code.** `gainsOf` (`lib/queries/kills-range.ts`) leaves out only members missing from the earlier or the later reading or from one between the windows, and members for whom `knownKills` has no known gain. These are the five cases the coordinator listed, and no other. Alliances that were not read are in their own list.
- **The translations of "Not counted"** are by 17 `translator` agents, one for each language (the translate-copy skill). Each change was checked: one line per language, plus one Spanish glossary row. The Ukrainian line was moved to the place it has in English, with the same words. Compared with `5de82b58`, only the stamps of `ledger.carriedWindows` (`08f20926` → `6a01e365`) and `killsRange.left` (new, `31110ef9`) changed. The coordinator's translation reviewer checked all 17 and found nothing that must change. ko and sv now have the clearer options. **No fluent speaker has checked them.**
  - de: Nicht gezählt. es: No contados. fr: Non comptés. id: Tidak dihitung. it: Non conteggiati. ja: 集計外. ko: 집계 제외. nl: Niet geteld. pl: Nie wliczeni. pt-BR: Não contados. ru: Не учтены. sv: Inte räknade. th: ไม่นับ. tr: Sayılmayanlar. uk: Не враховано. vi: Không tính. zh-CN: 未计入.

- **Where kill share was checked:** its only public uses are the event page's section, the ratio range, the link to the member list and the arrival line. No link card, Discord text or picture uses it.

### The note and where it is

`WindowsNote` shows `killsRange.windows`: "Changes in Might and Kills during the event count only inside its windows. Unknown kills are left out, so totals may be incomplete." It must always be true. It says "changes", not "kills gained", because an alliance's total also has the kills that joiners brought. It says "during the event" because histories and the ledger can also show the change since the previous event, which is not limited to the windows.

- **Event page:** above the ledger (once it has an End), under "Kills so far", in the pulse and its interval split, above the standings, under the Movers title (alliances and members), above the Kills by time totals (every range) and in War turnout (so far and at the End). Kill share has its own sentence instead.
- **Alliance page:** inside the summary, under the Movers title, above the member list, or instead at its Kills by time picker for a range other than Start to End.
- **`*` split:** in the open panel, under "Without them".
- **Histories:** inside each affected event's card, for alliances and players.
- **Day by day:** under the totals of a line with no change, once for an event's lines that follow each other.
- **The alliance's member history:** in each card whose changes are not shown.
- **"Through the event":** under its list, in place of the old text.
- **Compare:** under the "All alliances" title, above the alliance cards, the members and the player card, and for each affected event in the pulse. The first four name the event when only one of the two has several windows.
- **Other pages:** each affected event on the fight clock, and each alliance's turnout on the merge page.
- **Outside the pages:** the alliance link preview's text, in the page's language, and the Discord text when it has turnout or gains. The event and player link previews have no kills change, so they have no note.
- **Pictures:** "Known kills only" (`discord.image.knownKills`, English only, D48) is over Kills ▲ and over turnout in the Discord picture, which is 22 px taller for each label. On the alliance link card, it is under the kills change. At phone size it is as large as the change above it, so no figure was removed.

Where the flag comes from: the event page, compare, the pulse, the fight clock, live turnout, Kills by time, the player's history and Day by day, the Discord text and picture's kills, and the link card picture use the configured windows. The alliance page and its link preview, its history and turnout at the End use the End's window, which is above 1 only with several windows. `several` is absent with one window, and the public API removes it.

### Text in every language

Compared with dev: `killsRange.windows` changed and no longer has `{n}`, and these are new: `ledger.noTotal` (`{list}`), `ledger.carriedWindows` and `killsRange.left`, the last two with no placeholder. "Known kills only" is new and English only.

From the translation review, this round applies its 8 must-fixes: `windows` in th, zh-CN, ru and ko, and `noTotal` in ru, uk, es and sv. It also applies all 5 optional changes: `windows` in de, id and ja, and `noTotal` in de and ko. The English of both did not change. `carriedWindows` was translated in this session with each file's own words. **No fluent speaker has checked any of these texts.** The coordinator is having the new sentence and the changed rows checked separately.

| Language | `killsRange.windows` | `ledger.noTotal` | `ledger.carriedWindows` (new) |
| --- | --- | --- | --- |
| en | Changes in Might and Kills during the event count only inside its windows. Unknown kills are left out, so totals may be incomplete. | Alliances with missing or unknown figures, not counted here: {list} | Kill share isn't shown for events with several windows, because members can change alliances between windows. |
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
  - **The ratio's range.** No range that exists now changes (the coordinator asked for proof before this change). Only earlier events are read. Migration 0080 gave every event one window, and nothing updates or deletes `event_windows`. An event that exists can only get window 1. Only a scheduled Origin of Chaos week has several windows; the first is 2026-12-05. The tick normally creates its row from 24 hours before its Start. The weekly check (`QUOTA_CHECK_AT`) can also create it, and earlier if it is set to run earlier. `POST /api/snapshot` can create it earlier too, even before this change is live. In every case its event date is 2026-12-05, and a range reads only events before the one shown. Each claim was checked in the code (`eventsToCreate`, `runTick`, `nextEvent`, the setting's format, which takes any weekday, and the route), and `main` already has the two-window schedule and that route. **Production's setting and rows were not checked.** Manual rounds have one window, and rehearsals are not in `chainEvent`. So only ranges after that event can differ. The test adds an event with several windows after 12 others: their ranges stay the same, and a later event still reads those 12. Rows changed by hand in production could not be checked.
  - "Not counted (2)" uses brackets, so no language needs its own space or colon.
  - In Kills by time, a member counts in their alliance at the later reading. An alliance whose own kills are unknown can therefore count, through someone who joined it between the windows with a known gain.
- The coordinator decided the five items of the second review. These choices were made here:
  - A live interval with no known gain, for any alliance left in it, uses the existing "No reading".
  - Whole-server Kills by time shows "—" only when no member has a known gain.
  - Compare's kills totals and their percent base use only the alliances whose kills change is known in both events. The might totals did not change.
  - The merge page's turnout also has the note, because it is the same figure.
  - On the alliance link card, "—" for an unknown kills change shows only when the might change is known.

## Deviations

- The `*` split, the plain `*` and Movers' percent are figures at the End. They were wrong for the same reason, so they are fixed here.
- The texts before `killsRange.left` were translated in this session, following the translator's rules, and then stamped. The skill uses one agent per language. None was started for those; 17 were for `killsRange.left`.
- `lib/compute.test.ts`, a D160 property test: the old test said that unknown kills in any window make the whole change null. The D15 amendment replaces that rule, so the test now checks the new one (with no known kills, might stays and kills are null; with one window, there is still no change), with two fixed examples, worked out without `knownKills`, on the same random inputs.

## Verified

**The code changed after these results.** Everything in this list was run on **`0fbd9cde`**, unless it says otherwise, and with invented data only. `5de82b58` changed only this handoff. The last section has what was run on the later commits. The final `pnpm check` and full e2e are still to be run, once, on the final code. Earlier rounds' checks are in this file's history (`455381f9` and `6d5adef5`). The heavy jobs ran one at a time in the shared queues.

- **Reproduced:** on `d4c27065`, 14 of the 70 tests in the changed test files failed, one or more for each item, for the reason the item gives. The tests for the reviewer's breaks passed there, because that code was already right. The reviewer's `splitwords`, `limits` and `spread` showed items 3–5 there too. The stricter totals check and the live page's name came later.
- **Reviewer's cases** (copies; their files did not change):
  - `cases`, `trace` and `agree` (48 events, live against final, no mismatches) are exactly the same as their saved results on `455381f9`.
  - `trust`, against theirs: kill share is gone from every event with several windows (item 4), and S5 now lists the alliance that failed at the Start and every sample (item 7). Nothing else changed, and no one-window case changed.
  - `limits` and `splitwords`, against `d4c27065`: kill share is gone with several windows (item 4), and only split text of these events changed (item 5). `spread` stops, because it reads kill share rows that these events no longer have.
- **Model:** the reviewer's model, in a copy with two changes: left-out lists come from the event's list, and these events have no kill share. 300 live and 300 final events (2–4 windows), no differences. It checks 745 standings, 928 pulse parts, 260 "not counted" lists, 899 ledger rows, 765 splits, 2,881 member changes, 9,775 "Through the event" steps, 571 `left` counts, 973 Kills by time members and 504 End turnouts. All 300 final events have no kill share, no share shows in the pulse or the fight clock, and no unknown value became 0. Only 1 live event had an alliance that no reading had, so item 7 relies on its own test and `trust` S5. In 7 live events, the bars add up to more than the total, which is why shares are hidden.
- **One window:** against a separate copy of dev at `a568605e`, in 220 events (110 live, 110 with an End, two thirds with nulls). Of 1,058,425 values, only `progress.windows` differs, as expected: 821 values, 1 here and absent on dev. It compares every reader, the API's real response with its status and cache header, the Discord text, 22 Discord pictures and 22 link card pictures (by hash), and link card text. It also compares the HTML of the whole event page (without the shared header and footer), Kills by time (event page and member list), member lists with and without arrival lines, both histories, compare's cards, totals and pulse, the pulse and its splits, Day by day and "Through the event". The `*` panel's wrapper is folded back first; see Pages for its own check. The rest of the player, compare and fight clock pages, and the alliance page outside these parts, was not compared as whole pages.
- **Tests:** `window-views.test.ts` is new (16: items 1–8). `window-rules.test.ts` has 30, 4 of them new for the joiner checks and a fresh reading with no members. There are also tests in `carried`, `run-notify-turnout`, the API route and `windows`.
- **Broken on purpose:** 35 different rules, each with only its own tests: the reviewer's 8, at least one per item, and the live page's name. Every one was caught, for its own reason, and every file was put back with its hash checked. 34 were broken on the source of `53bbf7be`, and one of these twice, because its check that Day by day keeps every total was made stricter. The last one, and the one for the event's list again, were broken on `0fbd9cde`'s source, just before its commit. At that commit, the player page's line that gives Day by day its events had no test. `window-pages.test.ts` has one now.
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

### After the review of `5de82b58`

**The rule changed after this** (see the next section), and so did the Kills filter and the first End's card. These results are for the commits named here.

Only related tests were run here, as the coordinator asked. The final `pnpm check`, full e2e, the model, the one-window comparison and the real pages were **not** run on these commits. All data is invented.

- **Commits:** `cb000990` (the member history), `f458563c` (the kill share sentence and D83), `a0d713b4` ("Not counted", its translations and D15), `6abd9698` (the page tests), `fb9ceded` (D60 and D160), `d0d0b015` and `5546291f` (tests only). `a0d713b4` is the last commit that changes the app.
- **Reproduced:** on `5de82b58`'s code, with only `CardBody` exported for the test, 9 of the first 25 member history tests failed, with the figures in the table above. Every test of a card that must not change passed. The page and API tests came later. A first run, where all 25 failed, was not evidence: the test data had no source times.
- **Tests:** `member-history-windows.test.ts` (29) has 11 kinds of card, each with two windows and with one: the End against the Start, a daily update in the gap, an older update (no Start) and nothing; a daily update against the Start, with and without an End; and the cards that keep their changes. It also has the order, the filters, the real API route, both texts, the real page, and a whole flagged card that starts with an old response. The last one uses the real lazy part, with its first state replaced, because the tests have no browser.
- `window-pages.test.ts` (8) renders the real player, event, alliance and fight clock pages. It covers the review's breaks 8f, 8g, 1d, 2b, 4e, 4f and 5e, and "Not counted" in its five cases: the count and the names on the event page and in the alliances' lists, someone with known kills at the Start and the End, and someone ranked on the server's list but not counted in two alliances' lists. `window-views.test.ts` (17) covers 7b and 6c, both ways round. No app code changed for a test, except that `CardBody` is exported. 8h is a follow-up.
- **Related tests:** 913 passed for the member history code, before `cb000990`. 1,383 passed (220 files) for the texts, the translations and the tests, before `a0d713b4`. 111 passed on `5546291f`, for the last test changes. Types, lint and the translations' freshness passed too. Nothing timed out.
- **Broken on purpose:** 47, each caught for its own reason, and every file put back with its hash checked: 25 for the member history (in a copy of `cb000990`) and 22 for the pages and texts (in a copy of `fb9ceded`). Two were not caught at first. One was `LazyCardBody` not passing on the page's flag. The whole-card test was added for it. The other counted a gain for a member who misses a reading between the windows. The test's member missed both, so no gain was known anyway. They now miss only one. Both breaks were then caught in the worktree, and no app code changed.
- **Cost:** `0fbd9cde` (the same code as `5de82b58`) against `cb000990`, with 60 daily updates, 30 events and 100 members on PGlite, three runs of each in turn, holding both queues. The load average was 9–10. Lowest and highest of the three run medians, with two windows, in ms:

  | | Queries and rows, both | Before | Now |
  | --- | --- | --- | --- |
  | The page's cards | 3, 1,530 | 6.6–7.5 | 6.9–8.8 |
  | The filtered page | 3, 1,530 | 6.6–10.4 | 6.7–7.0 |
  | One card (API) | 3, 204 | 1.6–5.0 | 1.5–1.8 |
  | The might lists | 3, 3,090 | 14.0–19.9 | 14.1–14.5 |
  | The player's readings | 6, 322 | 15.7 | 15.1–15.6 |

  There is no new query: each event row has one more subquery on `event_windows`. With one window, the queries, rows and size of every answer are the same, and the times overlap, except for one slow run of the page's cards (15.7 ms, against 6.7–7.8 in the others). With two windows, the answers are only longer by the flag. The compared rosters had the same figures at the Start and the End, so this does not show the smaller answers without changes. It was not measured on Postgres or Neon.
- **Queue:** the first wait of the member history breaks was cancelled before it started (no child process), and the same batch ran in a separate copy. That wait's output ended with "exit 143" for `lockf`, and with exit 0 for its shell. Neither is a result.
- **Refused:** the env guard refused two searches: it read one pattern as an env file's name, and the other search, of `lib` and `app`, as one of the whole repo. They were not tried again in another form. The worktree guard refused one long command, which was split as it asks.
- **Not checked:** a real browser with an old response (the test replaces the first state), whether Vercel keeps the API's responses across a release, a page left open across a release, and production data or settings.

### After the review of `9fc811b4`

Only related tests were run here. The final `pnpm check` and full e2e, the model, the one-window comparison and the real pages in a browser were **not** run on these commits.

- **Commits:** `4f1440d4` (the rule, the first End, the Kills filter and their tests), `03117f45` (ko and sv; the last commit that changes the app), `0d9ece38` (a test for a player's first End), and then the decisions and this handoff.
- **Reproduced on `9fc811b4`**, with only the tests and their helper changed: 14 tests failed, each for its reason. 12 were in the member history: the five kinds of card with hidden changes and the card with a joiner and a leaver were not in Kills; a first End had the flag; a one-window event's Start and End had no change instead of 1,234 and 1,241; and three page tests (no hidden card in Kills; the page's note above the cards; and the note instead of the empty text for a first End). 2 were on the real player page: the same Start and End had no change and had the note. The tests for another two-window event and for the player's first End came after the fix. The player's first End was already right.
- **Tests:** `member-history-windows.test.ts` has 34, `window-pages.test.ts` 10 and `window-views.test.ts` 19. They have every kind of line and card in D60's rule, an event's own End and a daily update since its Start included, with several windows and with one. On the real history page: a hidden card alone in Kills, hidden, daily and one-window cards together, two older pages, a page with no match, a first End, the other filters, and one window. The test for a card that Kills lists also opens it under Kills: its own note is there.
- **Related tests:** 368 passed (48 files) before `4f1440d4`, with the translations. The 19 tests of `window-views.test.ts` passed before `0d9ece38`. Types, lint and the translations' freshness passed. No test timed out or was run again.
- **Broken on purpose:** **84 different breaks in total, and all are caught**, with every file put back and its hash checked. 56 ran in a copy of `0d9ece38`: 27 for the member history, 8 for Day by day, 3 for what the player page passes to it, and 18 earlier ones whose test file changed. One of the 8 also ran on the real player page. The other 28 are for rules that did not change, and their results are from the earlier rounds.
  - The member history's 27: breaks 1–6 have the new rule, 15 are the same, and 6 are new (another event's card, a first End, hidden cards left out of Kills, listed under every filter, every card listed in Kills, and a note for the whole page). Four breaks of `killsHidden` are gone with it.
  - Day by day's 8: three of the six earlier ones have the new rule. Two are new (another event's line, and a first End).
  - The two breaks of "No data" from the final review are the same as two of "Not counted", so they count once. Their checks are now on the real pages.
- **Cost, measured again** because the data sent changed (the queries did not): `0fbd9cde` (the same app code as `5de82b58`), `cb000990` (the history at `9fc811b4`) and `03117f45`'s app code, three runs of each in turn, holding both queues, at a load of 2.4–3.2. This time every member's figures change between the Start and the End. Lowest and highest of the three run medians, with two windows, in ms:

  | | Queries and rows, all three | `0fbd9cde` | `cb000990` | Now |
  | --- | --- | --- | --- | --- |
  | The page's cards | 3, 1,530 | 6.2–6.8 | 6.4–6.7 | 6.3–6.8 |
  | The filtered page | 3, 1,530 | 6.0–6.6 | 6.0–6.5 | 6.1–6.5 |
  | One card (API) | 3, 204 | 1.4–1.5 | 1.5–1.6 | 1.5–2.0 |
  | The might lists | 3, 3,090 | 13.0–14.2 | 13.3–15.2 | 13.3–16.9 |
  | The player's readings | 6, 322 | 13.7–15.0 | 14.0–15.2 | 14.1–14.7 |

  With two windows, an End's API response went from 15,057 to 5,779 bytes, and the filtered page's read from 166,456 to 120,066. The page's cards are 100 bytes longer, for five flags. `cb000990` and now are the same sizes, because this data has no first End and no other event's card since a Start. With one window, the queries, rows and sizes are the same in all three versions, and the times overlap. It was not measured on Postgres or Neon.
- **Not checked:** a real browser, whether Vercel keeps the API's responses across a release, production's data, rows and settings, and this branch merged with other PRs. A line or card that repeats another event's note was not looked for: "once for the lines of one event" only checks the line before, so if hidden lines of two events follow each other, the note shows once. That needs several missing readings, and it was so before.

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
  - It must also follow the final review's fixes: no "every fight" text, "Not counted" for members with no figure, only counted alliances in Kills by time, no kill share with several windows, the split's and compare's counts, left-out lists from the event's list (`ProgressRow.listed`, also when a view gets its rows another way), and no gap in Day by day or the alliance's member history.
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
  - The windows note can show on a player's event card with no End (the review's break 8h). No figure is wrong.
  - **Other dated changes that can include a gap.** They are not an event's result, and did not change. The player page's "You: +4.1% since Dec 5" and its typical member's percent can compare with an event's Start, for example in the daily update six and a half to seven days later (might only). The desk's recruit check shows might and kills from the first to the newest reading in its period, and either can be an event reading. The Friday message's count of members who lost might compares the newest reading, which can be an End, with an older daily update. "Race to #1" orders alliances by might changes between daily totals. No page shows the `killsChange` of the might lists (`lib/queries/might-unchanged.ts`). This was found by reading the code, not by running it.
    - **The reviewer's suggestions for their words and dates.** The reviewer read this code and did not run it, and found nothing that must be fixed before the merge. The coordinator's message does not give the exact words, so they are in the review's report.
  - The four optional changes to the translations of `ledger.carriedWindows`, and the other options for `killsRange.left`, wait for a fluent speaker.
  - Lifetime totals show 0 when all kills are unknown. Dev does this too, so it belongs with D15 and D173.
- Other follow-ups: marks on single figures (D173), might with a null, and `KVK_REASON_ON` (limit `scheduledEventKills` to KvKs or add up its windows before turning it on).

What was missing from the task prompt? Whether a member's figure should say that one of its windows is unknown.

PR: https://github.com/daniro-san/LAPTracker/pull/957
