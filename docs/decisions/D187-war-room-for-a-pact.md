## D187 — The war room: a signed-in room per pact, opt-in per alliance, alliances as centres, plans as drawn areas and a city split (2026-12-05, persona panel for the orchestrator, issue #1029 spike; proposes a D163 amendment)

Why: the owner (issue #1029, 2026-11-30 and 2026-12-01) wants a "public war-room planner" where the alliances of a server, for example a non-aggression pact, sketch their placement together, with no member names, only areas by alliance. It is separate from the desk planner (D176). Before building, he asked five questions: who signs in, what people see, whether an alliance must opt in, what the D163 amendment says, and how abuse is handled. On 2026-12-01 he handed the decision to a panel, and he is asked only where it cannot agree.

**The panel.** Six subagents, one per persona, each given the same written brief (the product today, the owner's comments, D163, D75, the map brief and the research below), with separate verdicts:

- a product strategist;
- the war lead (R4) of the owner's alliance;
- the war lead (R5) of a smaller allied alliance that has no desk;
- a game designer;
- a new member on a 360 px phone;
- an adversarial privacy and abuse reviewer.

The panel saw no player data. Two follow-up questions were put back to two personas (below), and both changed their position. The panel agrees on all five questions. On question 1, the way an alliance is removed from a room split the panel: two personas (our war lead, the game designer) wanted the host to remove alone, the allied war lead refused any creator power, and the other three did not say. Decision 2 closes it with a majority vote and no creator power. Only the allied war lead's condition was tested against that rule; the two others were not asked again. Nothing goes to the owner.

### Verdicts

Question 2 has three options. **A:** alliance-level only: each alliance as a centre and size, plus the areas it draws. **B:** every alliance's individual bases, gathered in one view. **C:** the viewer's own members individually, and the other alliances as A.

| Question         | Product                                                                                | Our war lead                                                   | Allied war lead                                                                                                                          | Game designer                                                                | New member                                             | Privacy reviewer                                                                                                                    |
| ---------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1. Sign-in       | Desk's Discord sign-in, host invites, cap about 10                                     | Desk sign-in, host invites by tag, anyone leaves, host removes | Own leaders via own Discord. Asked for a vote to admit; after follow-up: no vote, but pending invites shown to all and no creator powers | Through each alliance's desk, host removes, cap about 8, member list visible | Invited alliances only, sign-in page for a pasted link | Desk sign-in, invite + acceptance, cap 10. Asked for a role check on every request; after follow-up: accepts D71's 24 h             |
| 2. What they see | A, plus drawn areas                                                                    | C, plus drawn areas                                            | C                                                                                                                                        | A (C adds nothing the desk lacks)                                            | A, C at most                                           | A. Asked for 50×50 cells from at least 5 places; after follow-up: the desk's centre, since every member already sees it on its desk |
| 3. Opt-in        | Yes; non-members as faded centres                                                      | Yes, covers the centre too                                     | Yes, default off, covers the centre                                                                                                      | Yes for plans; non-members as faded centres                                  | Yes, not even a centre before                          | Yes; non-members show nothing                                                                                                       |
| 4. Data rules    | Signed-in only, centres not stored, PNG has no centres, delete 30 days after last edit | Same; PNG tags and areas only, no dots even our own            | Same; data leaves when the alliance leaves                                                                                               | Same; one current version, 30 days                                           | Same; label with a date                                | Eight bullets, taken into the amendment below                                                                                       |
| 5. Abuse         | A shows less than scrolling the game map; the room adds intent                         | Intent is the secret; attribution, instant removal, no ranking | Accepts a guess, never a target list                                                                                                     | Spy risk is intent; attribution, removal, hideable KvK staging               | Fears name + base, not a blob                          | B is "tracing"/"harvesting"; coarse A is not                                                                                        |
| Blocks under     | B, no sign-in, places in exports                                                       | B, no sign-in                                                  | B, a creator with hidden powers                                                                                                          | B                                                                            | B                                                      | B, no sign-in                                                                                                                       |

### Decisions

1. **Name and place.** It is the **war room**, not "public": nothing of it is ever on a public page. It lives under the desk, at `/w/[slug]/war-room` and `/w/[slug]/war-room/[room]` (and `app/(private)/api/w/[slug]/war-room/…`), so a viewer is always an officer of one alliance, behind `requireWorkspace` and the Insights switch (D126).

2. **Who signs in (question 1).** There is no separate account. A person signs in to their own alliance's desk with Discord, as today (D71: the alliance's leadership roles in its own Discord server, re-checked within 24 h; the desk allowlist). An alliance without a desk asks for one through the existing free flow (D130). The allied war lead's condition: it must take a few taps in simple English on an old phone.
   - **A room** belongs to one pact on one server. One alliance's desk creates it. That alliance may invite another tracked alliance of the same server by picking it from the tracked list.
   - **Joining.** An invite shows at once to every alliance already in the room. The invited alliance is in only after its own officers accept it on their desk. A room holds at most 10 alliances, counting accepted alliances and pending invites together, the example limit of one hosted Pathfinder (see the research below).
   - **No creator powers.** Once the room exists, the alliance that created it has no extra power. Any alliance in the room may invite. Nobody edits another alliance's areas or city picks.
   - **Leaving and removal.** Any alliance leaves at once with one tap. An alliance is removed only by a vote. This closes the split: two personas wanted the host to remove alone, and the allied war lead refused any creator power. The rules of the vote:
   - **Who votes:** only alliances that have accepted, other than the target. Pending invites do not vote.
   - **Majority:** more than half of those voters. A vote cast by an alliance that then leaves or is removed is cleared.
   - **Expiry:** a vote ends 7 days after it was opened, with the removal not done. The 7 days give officers who check the desk weekly one full cycle, and stop an old grievance from staying open for a new quarrel.
   - **Two alliances:** nobody can remove anyone, because the one other voter would be a creator in all but name. Either leaves with one tap.
   - **Cap:** pending invites count toward the cap of 10, so an accepted invite can always be taken.
   - **Closing:** the room closes when its last alliance leaves.
   - **People.** A person's access follows their own alliance's roles. A demoted officer can keep access for up to 24 h, as on the desk. The privacy reviewer accepts this as a residual risk, and the follow-up below records it.

3. **What they see (question 2): C, where everything shared is A.**
   - **Shared with the room:** each alliance that has accepted, as its centre and size. This is the desk's own read and marker: the mean of at least `MIN_PLACED` last known places, averaged in the database, with the newest daily roster time, drawn with `withOthers`. `mapClusters` in `lib/repo/map-clusters.ts` leaves out the caller's own alliance (`union_id <> ownUnionId`), because the desk draws its own members, not a centre. For the room, PR 2 changes the one function to take the set of alliances to read: the desk passes every tracked alliance but its own, as today; the room passes the accepted alliances of that room, the viewer's own included. There is no second copy of the query, so the room shows exactly what each member alliance already sees of the others on its own desk, and no more. Centres are never stored.
   - **Also shared:** each alliance's own drawn areas and city picks (decisions 5 and 6).
   - **Only to the viewer's own alliance:** its own members' last known places, as on the desk map (`nowMembers`, D163 amendment 2026-11-30g). They are drawn only in that alliance's own view, never sent to another alliance, and never exported. Showing them is a toggle, off at first.
   - **Never:** option B (any other alliance's individual bases), any other alliance's member name, uid or place, a search, a history or a time slider. All six personas block B.

4. **Opt-in (question 3).**
   - An alliance appears in a room, even as a centre, only after its officers have accepted that room's invite. Every tracked alliance that has not accepted shows nothing in the room. The product strategist and game designer would have allowed faded centres; the four others would not. The desk keeps showing them, unchanged.
   - Leaving, or being removed, takes the alliance's centre, areas and city picks out of the room at once.
   - **The members' board** says it in one line, for each room the alliance is in: "Your alliance is in the war room with {tags}. Other alliances see our area, never your base. Ask your officers." This was the new member's must-have.

5. **Drawn areas.** An alliance draws its own areas on the tile grid. Each area shows which alliance drew it and when it was last changed ("by [TAG], {date}"). An area has a phase: _Planned_ or _KvK staging_. An alliance's KvK staging areas stay hidden from the others until it chooses to show them (game designer). Areas follow the game's facts: none on the castle square (490–510) or on a city (13×13). The mud is allowed, as in D176.

6. **City split.** Any alliance in the room may mark any of the 86 cities (`CITIES`, `config/kvk-cities.ts`) "planned for [its tag]".
   - Two alliances marking one city show as **contested**, side by side, so nothing is settled quietly for the bigger one.
   - It is always "planned", never "held". Who holds a city is never stored or guessed.
   - The game's rules are flagged in neutral words, never enforced:
     - the limit of 6 cities per alliance (one constant, issue #1029, 2026-11-30);
     - the first city is Lv1;
     - a later city must border one already held. This is flagged only where the borders are measured, and nothing is said where they are not.
   - There is no count, table or ranking of alliances by cities planned (D75; our war lead: "our share should look agreed, not grabbed").

7. **Export.** There is one PNG, made in the browser as in D176. It holds the drawn areas, the city split, the alliance tags and the game's landmarks. It holds no centres, no member dots (not even the viewer's own), no names and no places. KvK staging areas are included only after their alliance has shown them. The exported image is the record a pact posts.

8. **Abuse (question 5).** Under C-with-A, a rival in the room learns no more than its own desk already shows it about every tracked alliance, and less than scrolling the in-game map, where bases show with their tags. What the room adds is intent: where the pact will settle and which cities it means to take. Intent is shared only by choice. The mitigations are decisions 2–7:
   - invite-only and signed-in;
   - pending invites visible to all;
   - instant leaving, and removal by majority;
   - attribution on every area and pick;
   - hideable KvK staging;
   - no history, search, ranking or other alliances' bases;
   - a PNG without places.

   Screenshots of a plan are an accepted risk, because plans change. A pact partner who switches sides takes away only plans and what the game already shows.

9. **Behind a flag:** `war-room` (D91), off by default. With it off, the pages and routes are 404.

### Proposed D163 amendment (appended to D163 by the first build PR, word for word)

**Amendment 2026-12-05 (persona panel, issue #1029, D187): the war room.** Every rule of this decision and its amendments stands, except as follows, and only for the war room of D187:

- **Where.** The war room is under the desk (`app/(private)/w/[slug]/war-room…` and `app/(private)/api/w/[slug]/war-room…`), through `lib/private`, after `requireWorkspace` and the Insights switch. It is shown only to officers of an alliance that has accepted that room. It is never on a public page, route, image, link preview or sitemap, and never in the public cache (D143).
- **Other alliances.** A room shows another alliance only after that alliance has accepted the room, and only as the desk's centre and size (`mapClusters`, at least `MIN_PLACED` places, averaged in the database). Never one of its members' places, names or uids. This narrows amendment 2026-11-28 (issue 817 part 2) inside a room: alliances that have not accepted are not shown there at all.
- **Own alliance.** An alliance's own members' last known places (amendment 2026-11-30g) may be drawn in its own view of the room, never in another alliance's, and never exported from the room.
- **Labels.** A centre says "Last known area of [TAG] · tracker data from {date}, {time} ST", with the note of amendments 28f–g. A city pick says "planned for [TAG]", and never "held".
- **Not kept.** Centres and places are read when the room is opened, never stored with a room, and have no history or time slider.
- **Never sent.** Rooms, areas, picks, centres and places never go to logs, `run_logs`, analytics or session replay (the room is inside `ph-no-capture`; events carry actions and counts only), AI or translation requests, Discord posts or a shared cache. Errors leave as codes through `privately`.
- **Export.** The room's PNG holds only drawn areas, the city split, tags and landmarks: no centre, no place, no name.
- **Kept for.** An alliance's areas and picks are deleted when it leaves or is removed. A workspace deleted under D125 counts as its alliance leaving: its membership, votes, areas and picks go, and the room goes on for the others. A room and everything in it is deleted 30 days after its last change, or when its last alliance leaves. A change is an alliance accepting, leaving or being removed, or an area or pick saved or deleted; an invite or a vote is not. A room is not in any alliance's download (D125), because it holds other alliances' plans; each alliance's own areas and picks are.

### Research (official sources, read 2026-12-05)

- **The game's terms**, section 6 ([Last Asylum: Plague terms of service](https://gpassport.globallap.com/center/ServicePrivacy/customize?keyWord=service_laas), linked from the [privacy policy](https://gpassport.globallap.com/center/ServicePrivacy/customize?keyWord=privacy_laas) on the [App Store listing](https://apps.apple.com/us/app/6756989323)). Read only; nothing was taken from the game client or its traffic.
  - The terms forbid bots, scrapers and unauthorised scripts (6(19)), reverse engineering (6(18)), and interfering with fair play (6(17)).
  - They forbid "tracing, harass, threaten" (6(4)) and "Harvest or collect any information about any user … including … geo-locations" (6(24)).
  - They have no clause on screenshots or fan sites.
  - Option B, every base of every alliance gathered and shared in one view, is the closest any option comes to 6(4) and 6(24), which is one more reason to reject it. Option A shares only alliance-level areas that alliances chose to share.
- **EVE Online, community mapping tools.** [EVE University's Pathfinder page](https://wiki.eveuniversity.org/Pathfinder) and [one hosted Pathfinder](https://pathfinder.eveuniversity.org) describe private, corporation and alliance maps. An alliance map may be shared with named other alliances, up to a limit set per host (for example 10). Access follows the in-game group, not a link. Pathfinder is a community tool, cited for how alliances share map plans, not as an official source.
- **EVE Online SSO** ([developers.eveonline.com/docs/services/sso](https://developers.eveonline.com/docs/services/sso/)). "The user must explicitly consent to all the requested scopes", the location scope included, and players "can revoke access at any time". Here this means: consent before showing, and leave at any time.
- **Foxhole War API**, the developer's own public map data ([github.com/clapfoot/warapi](https://github.com/clapfoot/warapi)). It publishes towns and structures with a team id, and "Team-specific data and forward bases are excluded". It never shows individual players. Here this means: a shared map of team-level areas.
- **Supercell Fan Content Policy** ([supercell.com/en/fan-content-policy](https://supercell.com/en/fan-content-policy/)). Fan tools are allowed when they are non-commercial and unofficial, and permission can be revoked at any time. Here this means: keep the room free, and avoid giving a publisher a reason to object.
- **Location sharing among a closed group:**
  - [Google Maps Location Sharing](https://support.google.com/maps/answer/7326816?hl=en): off by default, you choose who sees you, and you stop per person.
  - [Apple Find My](https://support.apple.com/guide/findmy-mac/fmm4c63e0e9f): stop for one person or for everyone; the others may notice.

  Here this means: opt-in per alliance, instant leaving, and visible membership.

- **GDPR**, articles 5(1)(c), 5(1)(e) and 25 ([Regulation (EU) 2016/679](https://eur-lex.europa.eu/eli/reg/2016/679/oj)): data minimisation, storage limitation, and privacy by design and by default. Here this means: centres not stored, and 30-day retention.

### Build plan (each PR behind `war-room`, against `dev`)

1. **Rooms and membership.**
   - **Scope:**
     - one migration: rooms; room alliances with their state (invited, accepted, left), who invited whom and when; and removal votes;
     - `lib/private/war-room.ts` with the access rule (the viewer's alliance has accepted the room);
     - `/w/[slug]/war-room`: list, create, invite from the tracked alliances of the server, accept, decline, leave, and vote to remove;
     - the cap of 10 (accepted alliances and pending invites together);
     - the removal vote rules of decision 2, and their 7-day expiry;
     - deletion of a deleted workspace's rows from the room (it counts as leaving);
     - the daily purge of a room 30 days after its last change, as defined in the amendment (the flag may go on once PR 1 is merged);
     - the members' board line;
     - the flag;
     - the D163 amendment above, appended;
     - the glossary term "war room".
   - **Tests, one per rule:** a non-member alliance gets 404; an invited alliance that has not accepted sees only the invite; leaving removes access at once; removal needs more than half of the other accepted alliances and a pending invite does not vote; a two-alliance room cannot remove; a vote expires after 7 days; the creator cannot remove alone; the 11th invite is refused; a deleted workspace leaves the room and the others keep it; the purge; another workspace's slug gets 404.
   - **Screenshots:** list, invite and accept at 360 and 1280, light and dark; the board line at 360.
2. **The room's map.**
   - **Scope:**
     - the planner's sheet (castle, turrets, mud, 86 cities at true scale; the A2 engraved style, `MapExpand`);
     - the accepted alliances' centres, the viewer's own included, through `mapClusters` changed to read a given set of alliances (the desk's call unchanged);
     - the own members toggle (off at first) through `nowMembers`;
     - the labels of the amendment, always on screen at 360 px.
   - **Tests:** the room read never returns a non-accepted alliance or another alliance's member field (a privacy guard like `test-privacy-guards`); the viewer's own alliance has a centre in the room; the desk's read returns what it did before; own members only for the own alliance.
   - **Screenshots:** the map at 360, 390 and 1280, light and dark. Then the review gate in COMMON.md: designer, game designer, game artist, user persona and adversarial reviewer, against the map brief.
3. **City split.**
   - **Scope:**
     - picks per alliance per city, with "contested";
     - flags for the 6 limit, Lv1 first, and borders where measured;
     - no ranking;
     - attribution;
     - deletion on leave or remove.
   - **Tests:** contested when two pick one city; each flag; one alliance cannot change another's pick; leaving deletes the leaver's picks.
   - **Screenshots:** a contested city and the flags at 360 and 1280.
4. **Drawn areas.**
   - **Scope:**
     - areas on the tile grid with the _Planned_ and _KvK staging_ phases;
     - staging hidden until its alliance shows it;
     - the placement rules from `canPlace` (castle, cities);
     - attribution.
   - **Tests:** staging hidden from other alliances until shown; an area on a city refused; one alliance cannot edit another's area.
   - **Screenshots:** drawing on a phone (drag and tap) at 360, and 1280.
5. **PNG export.**
   - **Scope:** the browser Canvas export of D176, with areas, city split, tags and landmarks.
   - **Tests:** the export's input holds no centre, place or name; unshown staging is left out.
   - **Screenshots:** the exported image at the game's post size.

**Measure after release:** room created; alliance accepted (room size bucket, no tag); plan saved and PNG exported (by kind). They carry no player data, no tag and no place. Success: rooms with at least 2 accepted alliances within 14 days of the flag going on, and saves in the week before a KvK.

**Smallest first value:** the product strategist would ship the city split before the drawn areas, since it uses no player data. The order above keeps it third, because it needs PRs 1 and 2 to exist. PR 4 may be dropped if PR 3 meets the pacts' needs.

### Follow-ups

- **For the owner: the centres can show a member's base exactly over two readings.** This applies to the desk and to the room. When an alliance's count goes from n to n+1 between readings, the newcomer's place is (n+1)·c′ − n·c, where c and c′ are the old and new centres. The privacy reviewer found this. It holds on every desk map today, without any room. Amendment 2026-11-28h was the owner's choice ("keep the centres"), so a change needs him. The options:
  - a coarse cell instead of a point;
  - at least 5 places;
  - no new centre for a reading in which membership changed.

  The room adds nothing to it as long as it has no history.

- The 24 h window for a demoted officer (D71) also applies to the room. Record it with the follow-up above.

### Amendment 2026-12-05b (build agent, PR 1 of the build plan)

- **No "left" state.** The migration (0115) keeps `war_room_alliances` with the states `invited` and `accepted` only. Leaving, declining or being removed deletes the alliance's row, so nothing of a former member stays in the room. The build plan's "state (invited, accepted, left)" is replaced by this.
- **Rows name alliances, not workspaces.** A room's rows hold `union_id`, so a tracked alliance with no desk can be invited and accepts once it has one (decision 2). Who invited is the inviting alliance, never a person. The rows are in `WORKSPACE_TABLES` with the `union` scope and are never downloaded; a deleted workspace's alliance leaves each room first (`leaveEveryRoom`).
- **Analytics not in PR 1.** "Measure after release" needs events without the alliance's tag, and `ws_action` carries it (issue 452). PR 1 sends no war room event; a later PR adds tag-free ones.
- **"One tap" means no waiting and nobody else's say, not one touch.** Leave, Decline and a removal vote ask once ("Leave this room? …", with "Not now" first) before they send, because DESIGN.md says nothing is deleted on one tap and none of the three can be taken back (designer and allied war lead review of PR 1). Leaving still needs no vote, no wait and no other alliance.
- **What the invited alliance is told.** The invite card names the other alliances already invited (pending invites are shown to all) and says the room sees the alliance's tag, its area on the room's map (one centre of its members' last known places, never one member's place or name) and the plans it adds. An open removal vote on an alliance is shown to that alliance too.
- **A removal happens only when a ballot is cast (orchestrator, review of PR 1258).** A removal needs a vote cast that reaches the majority. A leave clears the leaver's own ballots and never removes anyone by itself, even when the smaller room would make an open vote's count enough; the next ballot cast is judged against the new count. A decline changes no count.

### Amendment 2026-12-05c (build agent, PR 2 of the build plan: the room's map)

- **One read, two sets.** `mapClusters(db, which, day)` takes `{ not: unionId }` (the desk: every alliance but its own, the same statement as before) or `{ in: unionIds }` (a room: its accepted alliances, the viewer's own included). A test pins the desk's output.
- **Who sees what.** `warRoomMap` (`lib/private/war-room-map.ts`) reads a room only through `acceptedRoom`, the check `warRoomView` uses. The viewer's own members are read only when its officer opens `?members=1` ("Show our members"; off at first), always for `access`'s own alliance, never for an alliance named by the room. Each member has their newest place only, with no trail, so the room has no history. A member's card shows what the desk's map shows for that member (place, its tracker time and server, might, last seen in game).
- **Labels.** Each centre carries its alliance's id (`unionId` on `MapCluster`), and each row is matched to its centre by that id, never by tag, which can be missing, changed or shared. Under the map, each accepted alliance has one row: its tag and "Last known area: X, Y · n members", or "No area" with fewer than `MIN_PLACED` places. One line gives the tracker data's day and newest time, and says some alliances' data may be older. This replaces a time on each centre. `mapClusters` returns one newest time, and a time per alliance would change the desk's read. The map's note and legend are the room's own: every centre is "an alliance of this room".
- **The sheet.** The room's map is the desk's true-scale engraved map (`NowMapBody`, `MapShown`, `KvkMapTrueScale`, `MapExpand`). With the scene's `room` flag it also draws the 86 cities with the planner's art (`CityLayer`) and has a city row in its legend. It shows no "In this view" member count while no member is shown. The desk's maps do not set the flag.
- **The e2e leak guard** allows, on a war room page only, each accepted alliance's exact centre, the own side's places with `?members=1`, and SVG path data (the castle's and cities' drawing).

### Amendment 2026-12-05d (build agent, PR 3 of the build plan: the city split)

- **Picks name a city by its coordinate.** `war_room_city_picks` (migration 0116) holds the room, the alliance (`union_id`) and the city's X and Y from `CITIES` (columns `city_x` and `city_y`, because a column named `x` or `y` never leaves in a download); nothing else, no person and no time. Its foreign key to the alliance's row in the room deletes an alliance's picks when it leaves, is removed, or its workspace is deleted (`leaveEveryRoom`), and with the room. The table is in `WORKSPACE_TABLES` with the `union` scope; it is the one war room table in the alliance's download ("war-room-city-picks"), as the D163 amendment says: its own picks only.
- **A pick saved or deleted is a change** (`changed_at`); a repeat that saves or deletes nothing is not.
- **Only an accepted alliance picks, and only for itself**; an invited alliance or one not in the room gets 404, a place that is not one of the 86 cities 400.
- **The flags are the viewer's own alliance's only**, under the list, in neutral words with "Nothing is blocked". Another alliance's plan is never flagged on the viewer's page: the rules are each alliance's to weigh, and a flag on a partner's plan would read as policing it.
  - Over the limit: more than `CITY_LIMIT` (6) cities planned.
  - Lv1 first: no Lv1 city among the alliance's picks. Holdings are never stored, so the words say it as a condition: "an alliance that holds no city yet starts with a Lv1 city".
  - Borders (regions touch, not the cities, and the words say so): a pick is flagged when its region and every other pick's region are measured (`MEASURED_REGIONS`: Sky, Nightfall and Lionheart Fortresses, Temple of Chaos, issue 1029's traced corners) and it shares a measured border (`MEASURED_BORDERS`) with none of them. Where any of them is not measured, nothing is said.
- **The list is by city, never by alliance**: contested cities first (what the pact has to agree), then the game's City List order (by level), each "Planned for [TAG]" or "Contested: planned for [TAG] and [TAG]", the tags in alphabetical order, and one line on agreeing a contested city in the room. No count per alliance is shown.
- **The map.** A planned city has a dashed frame (a plan, never a holding) and its tags in a square cartouche beside it: the viewer's own ruled in plum, another's in ink, a contested city's frame in seal red and its tag a solid seal chip (with three or more alliances, the first tag and "+N", so the tag stays inside the box it is placed with; the list names every alliance). The tags are placed by the map's one tag rule with the alliances' and members' tags (`withOthers` in `kvk-map-others.ts`, then `labelsOf`): never over a city, an area or another tag, and over the castle only when nothing else is free; a city with no free spot keeps its frame without a tag, and the list names it. Fit holds every planned city, so another alliance's plan is never off the first view.
- **The scene's `room` flag is now `room: { cities }`** (the planned cities with their tags) instead of a boolean, and `RoomCityLayer` (`app/(private)/_ui/RoomCityLayer.tsx`) replaces PR 2's `CityLayer`: it draws the 86 cities, the planned frames and their tags. The desk's maps still leave `room` unset and draw no city. This supersedes amendment 2026-12-05c's naming under "The sheet" (the scene's boolean `room` flag and `CityLayer`).
- **The centre mark (PR 2's open item), for the room only:** the cities no alliance plans are drawn at half strength, and the alliance's area mark is heavier (a ruled diamond round the dotted one, a larger dot). The desk's maps keep the light mark and full cities.

### Amendment 2026-12-05e (build agent, PR 5 of the build plan: the PNG; PR 4 held)

- **PR 4 (drawn areas) is held** by the orchestrator until real use shows the city split is not enough, as "Smallest first value" allows. The PNG ships without drawn areas or KvK staging areas, so the build plan's "unshown staging is left out" test has nothing to test yet; it comes with PR 4 if PR 4 is built.
- **What the picture holds.** The city split (each planned city's dashed frame and its tag "[TAG] · Lv6"; contested in seal red), the alliances' tags in the title, and the game's landmarks on the room map's grid: the castle and turrets, the mud and the 86 cities (unplanned ones lighter). The head says when it was made ("{date}, {time} ST") and, in bold, "Planned, not held: the plan of the alliances in this room, not who holds a city", and what X, Y names. "Planned, not held" is also ruled in the map's corner and in the footer, so a cropped or re-shared picture still says it (designer and allied war lead review). Under the map, a legend (planned, contested, a city no alliance plans) and every planned city in words (contested first). No centre, no place, no member name, no count.
- **Its input is the room's view only.** `roomPngOf` (`app/(private)/_ui/war-room-png-data.ts`) builds it on the server from `RoomView` (tags and picks); the map read (`warRoomMap`: centres, sizes, own members) is never passed to it. A test pins the input's keys and checks that every text drawn comes from that input, and that a number stands only inside an input line or as a grid number (a multiple of 50).
- **One tag colour.** The picture is the whole pact's record, so the exporter's own tags are not ruled in plum as on its page; contested tags are a seal chip, the rest ink.
- **The pipeline is D176's.** The plan PNG's Canvas 2D pieces (`map-plan-png-art.ts`, `map-plan-png-map.ts`, `canvasOf`, `savePng`), the planner's city engraving and the map's tag rule (`labelsOf`); no new dependency. 1080 px wide, tags at 30 px (D176's floor for a picture's main marks). It frames the planned cities and the castle with room for the tags, at least 120 tiles across.
- **Who exports.** An officer of an accepted alliance, from the room page, when a city is planned. The button sits in `data-write`, as the plan's Export PNG, so a read-only seat sees none. The file is `war-room-<id>-cities.png`.
- **Not taken from the review:** a list grouped by alliance with counts (decision 6 and amendment 2026-12-05d: by city, never by alliance, D75) and the Lv1 flag in the picture (the flags are the viewer's own alliance's only, never shown on a partner's plan).
