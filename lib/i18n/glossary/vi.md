# Glossary: vi

Words already used in `lib/i18n/vi.ts`. Reuse them so the pages stay consistent; add a row when you coin a term another key will need again (translate-copy skill).

| English                   | vi                              | Key and use                                                                                                                                |
| ------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Server 325 · Event Ledger | Máy chủ 325 · Sổ sự kiện        | `site.ledger` — the page title                                                                                                             |
| Ledger                    | Sổ                              | `site.home` — the ledger, as a breadcrumb                                                                                                  |
| kept by the Old Grandmas  | do Old Grandmas ghi chép        | `site.byline` — Old Grandmas stays a name                                                                                                  |
| Alliance                  | Liên minh                       | `ledger.alliance`                                                                                                                          |
| not in a tracked alliance | Ngoài các liên minh theo dõi    | `compare.notTracked` — player view                                                                                                         |
| Member                    | Thành viên                      | `ledger.member` — a player inside an alliance                                                                                              |
| Player                    | Người chơi                      | `ledger.player`                                                                                                                            |
| Event                     | Sự kiện                         | `ledger.event` — a game event                                                                                                              |
| Rank                      | Hạng                            | `ledger.rank` — the #n position                                                                                                            |
| Ranking                   | Xếp hạng                        | `ledger.ranking` — the game's server rank                                                                                                  |
| joined                    | vào                             | `ledger.joined` — after +n                                                                                                                 |
| left                      | rời                             | `ledger.left` — after −n                                                                                                                   |
| Stale                     | Cũ                              | `fresh.stale` — data not fresh                                                                                                             |
| server time               | giờ máy chủ                     | `time.serverTime` — after a time: 14:01 …                                                                                                  |
| ST (server time)          | GMC (giờ máy chủ)               | `history.throughTime` — the column head for the server clock; "Giờ (GMC)"                                                                  |
| your time                 | giờ của bạn                     | `time.yourTime` — after a time, the viewer's zone                                                                                          |
| Exact numbers             | Số chính xác                    | `site.exactNumbers` — the toggle; legend.rounded names it                                                                                  |
| Manual round              | Vòng thủ công                   | `site.manualRound` — an event the admin runs by hand                                                                                       |
| Leader                    | Thủ lĩnh                        | `leadership.leader` — the R5                                                                                                               |
| Run by hand by the admin  | Admin chạy thủ công             | `status.byHand`                                                                                                                            |
| grandma                   | bà                              | the voice in empty states and errors                                                                                                       |
| Grandma noticed           | Bà để ý                         | `ledger.movers` — the biggest gains and losses per event                                                                                   |
| Start / End               | Bắt đầu / Kết thúc              | `status.start` / `status.end`, `compare.lead`                                                                                              |
| Median                    | Trung vị                        | `ledger.progressMedian` — an alliance's median member                                                                                      |
| Chart                     | biểu đồ                         | `ledger.progressEmpty`, `ledger.chart` — the Might chart                                                                                   |
| Live                      | Trực tiếp                       | `ledger.live` — the live strip and section                                                                                                 |
| reading                   | lần đọc                         | `ledger.liveReadings`, `ledger.liveNoReading` — one poll of the game's standings                                                           |
| kills gained              | tiêu diệt tăng                  | `ledger.withKills`, `ledger.topShare` — the event page's kills lists                                                                       |
| peak                      | đỉnh                            | `ledger.liveLast` — the highest value in the span                                                                                          |
| Merge                     | Sáp nhập                        | `merge.*` — the merge simulator and its link                                                                                               |
| cap                       | giới hạn                        | `merge.cap`, `merge.over`, `merge.capAssumed` — the member cap                                                                             |
| kill share                | phần tiêu diệt                  | `ledger.carried`, `ledger.carriedHelp` — an alliance's share of the kills gained                                                           |
| might share               | phần Lực Chiến                  | `ledger.carriedMightMark` — an alliance's share of the might at Start                                                                      |
| pts (percentage points)   | điểm %                          | `ledger.carriedPoints` — after a gap, `+6.1 điểm %`                                                                                        |
| Standing                  | thứ hạng                        | `standing.title`, `standing.was`, `standing.lead` — an alliance's rank by might over time                                                  |
| Tracked alliances         | Liên minh theo dõi              | `standing.server`, `balance.total` — the sum of the tracked alliances, never the server                                                    |
| daily update              | lần đọc hằng ngày               | `flow.notCounted`, `balance.trendHelp`, `standing.help`, `history.daily` — the once-a-day read of the member lists                         |
| Statement                 | Tuyên bố                        | `statement.title` — the alliance's own in-game text, not ours                                                                              |
| seat                      | chỗ trống                       | `statement.seats`, `statement.seatOne` — a free place in the alliance                                                                      |
| Ranks board               | bảng xếp hạng                   | `alliances.*` — the server's alliance board, by might                                                                                      |
| Matchup                   | Đối đầu                         | `kvk.title` — the KvK section on the event page                                                                                            |
| Alliances recruiting      | Liên minh đang tuyển thành viên | `alliances.recruiting` — the section of alliances with a free seat                                                                         |
| Minimum                   | tối thiểu                       | `alliances.minMight`, `alliances.minHq` — an alliance's entry requirement                                                                  |
| Quest points              | Điểm nhiệm vụ                   | `alliancePage.active`, `alliancePage.read` — a member's quest points since Monday                                                          |
| Help coins                | Xu trợ giúp                     | `alliancePage.coins`, `alliancePage.read` — the Alliance Help coins a member gave that day                                                 |
| Tech donated              | Góp công nghệ                   | `alliancePage.tech`, `alliancePage.read` — the tech a member donated that day                                                              |
| Event window              | cửa sổ sự kiện                  | `killsRange.windows`, `killsRange.gap` — an event's time span between its start and end, a range can cross several                         |
| Pace                      | nhịp                            | `race.lead`, `race.line`, `race.none` — the middle of an alliance's last weekly changes in might                                           |
| Pre-KvK (from Start)      | Trước KvK (từ Bắt đầu)          | `killsRange.preKvk` — a KvK's whole event from Start to End, the leaders' fights before the KvK opens included; `killsRange.kvk` keeps KvK |

- Might, Kills, Members and Level: the word in "Game terms (from the game)" below, also inside labels (`± Might`); English where that section has none. Never coin one (D52).
- Counts read `Label: {n}` so no plural forms are needed.

## Game terms (from the game)

The game's own word for each term, with the page that shows it in the game's text and the quote. A term not listed stays English. Add a row only with a source that carries the game's own text (datamined text or an in-game screenshot), never a guide's prose (D52).

| English            | vi                         | Source                                                                                                | Quote                                                                     |
| ------------------ | -------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Might              | Lực Chiến                  | https://lastasylum.gg/vi/events/alliance-duel                                                         | công hội có hơn 20 thành viên vào Chủ Nhật và Lực Chiến đạt TOP32 máy chủ |
| Kills              | Tiêu diệt                  | https://lastasylum.gg/vi/events/kingdom-war                                                           | bảng xếp hạng Điểm tiêu diệt kẻ thù sẽ bị khóa                            |
| Members            | Thành viên                 | https://lastasylum.gg/vi/research/alliance                                                            | Tăng tốc độ thu thập Tài Nguyên của Thành viên Công Hội                   |
| Server fight clock | Đồng hồ giao tranh máy chủ | `ledger.fightClock` — the section heading and its link                                                |
| Share of the kills | Phần Tiêu diệt             | `ledger.fightClockShare`, `ledger.comparePulseHelp` — an event's share of kills                       |
| English            | vi                         | Source                                                                                                | Quote                                                                     |
| -------            | ----------                 | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Might              | Lực Chiến                  | https://lastasylum.gg/vi/events/alliance-duel                                                         | công hội có hơn 20 thành viên vào Chủ Nhật và Lực Chiến đạt TOP32 máy chủ |
| Kills              | Tiêu diệt                  | https://lastasylum.gg/vi/events/kingdom-war                                                           | bảng xếp hạng Điểm tiêu diệt kẻ thù sẽ bị khóa                            |
| Members            | Thành viên                 | https://lastasylum.gg/vi/research/alliance                                                            | Tăng tốc độ thu thập Tài Nguyên của Thành viên Công Hội                   |
| Bloc               | khối                       | `balance.bloc`, `balance.builder`, `balance.addTo`, `balance.clear` — the bloc builder and its groups |

Level stays English: the game writes a level as `Lv.` before the number (`Nhà Thờ Lv.14`); `cấp` appears only in prose. In the game an alliance is a guild (Công Hội); this file still says liên minh.
