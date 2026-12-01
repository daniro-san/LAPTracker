## D178 — Caravan suggestions blend the week's signals, and each caravan has up to two standby (2026-11-30, owner, issue #1059; amends D127 for the caravan suggestions)

Why: officers fill an Alliance Caravan's seats and then look for one or two people who can step in when the chosen Coachman or VIP is offline. They also pick by more than daily quests: who donates, who helps, and who lost a lot of might at the last KvK and needs the Coachman's resources to rebuild. The owner set this out in three comments on issue 1059 on 2026-11-30. The last one replaces the "KvK might lost first" order of the second.

**The blend.** Each pick (the Coachman, the VIP or Guardian seat, a standby) ranks members by a weighted average of the week's known signals. The signals are:

- the week's daily quest points (`active`, D127);
- tech donated (`daily_tech`);
- Alliance Help coins (`daily_honor`);
- might lost from Start to End of the newest KvK, from the KvK debrief's read (`kvkMightLost`), only for a caravan 1 to 7 days after that KvK;
- days since the member's last caravan role (no role yet waited longest).

Each signal is a percentile within the alliance: the share of the members with that signal whose value is at or below the member's. So no single figure dominates. The weights per pick live in `WEIGHTS` in `lib/private/caravan-suggest.ts`. Might lost weighs 3 for the Coachman and 1 for the other picks. Daily quests and the wait weigh 2, tech and coins 1.

**Missing data (D75).** A signal the member does not have is left out of their average. It is never counted as 0 and is never a reason. A member that a read of the week lists with nothing that week has 0 quest points, tech or coins: that is a known value. Kills gained join the blend once the #929 switch is on, as a new signal in `Signal` and `WEIGHTS`.

**What officers see.** No score and no figure. Each suggestion shows its top one or two reasons, all good news: "Usually online at this time", "Did daily quests this week", "Donated a lot this week", "Helped a lot this week", "Lost the most at the last KvK; this helps them rebuild", or the wait ("no caravan role yet", "last role 12 days ago"). Tech, coins and might lost are reasons only for the alliance's top quarter (percentile 0.75 or more). Chat activity and the rest of an officer's judgement stay with the officer: suggestions only suggest.

**Standby.** Each caravan week keeps up to two standby members in `calendar_occurrences.standby` (migration `0103_caravan_standby`): uid and public name, as the seats keep them. Officers pick, swap and remove them like the seats, with the same field versions and 409. Two standby are suggested per caravan, under the seats' rules: not away, no caravan role in the last 7 days, not seated, and not already on standby. Members whose usual hours (`usualOf`, issue 873) hold the caravan's server hour come first, then the blend. A standby is never seated: picking a standby for a seat takes them off standby, and a seated member is refused for standby.

**The 7-day rule.** Only a seat is a caravan role. Standby never counts. A standby moved into a seat counts from that caravan's day, as any seat.

**Where it shows.**

- The desk's Caravans page: the picker's suggestions and the standby rows.
- The calendar's roles line: "Coachman: A · VIP: B · Standby: C, D", names only.
- The member's own week on the board: "you are on standby".

Tech, coins, might lost and usual hours stay on the server, as D71, D76 and D163 allow for the own alliance's desk. They never go to logs, Discord, AI, analytics or the roles line.

**Amendment (2026-12-01, issue #1130, D179).** Members may ask for a caravan role from their own page. A suggested member who asked for that pick gets the good-news reason "Asked for this role" ("Asked for a caravan role" for standby); the ranking and who qualifies do not change. Each picker also lists, below the suggestions, the members who asked and qualify under the rules above, oldest ask first. Seating a member clears their ask; standby does not. See D179.
