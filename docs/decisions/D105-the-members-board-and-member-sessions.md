## D105 — The members' board: a read-only page for regular members behind a 30-day member session (2026-11-17, owner, 11z, issue 331; amends D71, D73)

Why: the owner told an officer that regular members "can log in but will just see the calendar of events and the notices". Under D71 and D73 a member with no leadership role landed on "No access". The persona panel of regular members (issue 301, 2026-11-16) shaped the first slice, and the owner approved it on issue 331. The issue asked for "D80"; D80 was already taken, so this is D105.

Amends D71's "Regular members are out of scope" and "Leadership only", for this one page only. Amends D73's no-access reasons: `no_role` is no longer reached from the sign-in.

**Who gets in.**

- The sign-in (D71, D73) is unchanged up to the role check: Discord OAuth, then the member's roles in the workspace's Discord server.
- A leadership role, or an allowlist entry that still runs, gives an **officer session**, exactly as before (D99: role checked every 24 hours, seven days at most).
- Anyone else who is **in the workspace's Discord server** gets a **member session**. That includes an officer whose role was taken away and an allowlist entry that has expired.
- Outside the server: `not_member` (or `allowlist_expired`), as before. A blocked account stays blocked.
- The member is stored in `workspace_users` (Discord id and display name) like an officer, so that `blocked` and "Sign out everyone" reach them.

**The tier.** `workspace_sessions.tier` is `officer` (the default, so every session from before stays an officer's) or `member`. A renewal renews only a session of the same person and tier. When the tier changes, the browser's old session is deleted and a new one is made.

**Session length: 30 days** (`MEMBER_SESSION_MS`). There is no role check in between. A trip through Discord on a phone whose browser is not signed in to discord.com shows Discord's sign-in page, and that is what loses members. After 30 days the board sends the browser through Discord silently (`prompt=none`), as D99 does for officers.

- Cost: someone who leaves the Discord server keeps the board for up to 30 days. The board shows only what officers chose to show members, which is posted to the members' Discord channel anyway, and nothing about any person.
- "Sign out everyone in this workspace" on `/admin` also ends member sessions.
- **"Sign out members"** (owner, 2026-11-17), beside it on `/admin`'s workspace card, ends only the member sessions of that workspace; officers stay signed in. It asks first in a sheet ("Sign out every member in /w/<slug>? Officers stay signed in. …"). It is `POST /api/admin/workspaces/sign-out-members {workspace_id}`, behind the PIN with the PIN's rate limits (D3), like the card's other actions. A member who still belongs signs in with Discord again.
- The officer rules (D99) do not change.

**The two doors.**

- `requireWorkspace` serves only a session whose tier is `officer`; any other tier is refused with the reason `member`. `createSession` has no default tier: every caller names one. Every officer page sends it to `/w/[slug]/board` (`refuse.ts`). Every officer API route answers `401 {"code":"signed_out"}`, the same answer as no session.
- `requireBoard` gives a `BoardAccess`: a different branded type with no `WorkspaceAccess`, so no officer read can take it. It admits a member session (until its end) and an officer session (with the page rule of D99), so officers can preview the board.
- `app/(private)/api/w/[slug]/member-session.test.ts` walks every route under `api/w/[slug]` except a commented exclusion list (login, where sign-in starts, and logout, which every tier uses; the board and how-to are pages, not API routes). Each route and method has a minimal valid request in a fixture map (origin, JSON body or picture, query), so it passes its own checks and reaches the session check. No session and a member's session must both get `401 signed_out`, and the same request with an officer's session must not get 401. A new route without a fixture fails the test, and so does one that answers before its session check.
- Sign out works for a member session too.

**Where a member lands.** A member's sign-in always ends on `/w/[slug]/board`, whatever page was asked for. `/w/[slug]` and every desk page send a member there.

**What the board shows** (`lib/private/board.ts`, `/w/[slug]/board`, read-only, EN · PT · FR):

1. **This week.** The next seven server days, today first. Only Calendar entries with "Members can see this" (`for_members`). Each entry shows:
   - its title;
   - its time on the viewer's own clock (the browser's zone, "15:00 your time"), with server time beside it ("16:00 ST");
   - its notes and its link;
   - its linked notice (D102), only when members can see that notice too.

   This week's Alliance Duel theme, when marked, sits above the days. Caravan seats (coach, VIP, Guardian), authors and edit history are never read into the board.

2. **Notices.** The notices whose newest `for_members` is "true" and whose `ends_on` is empty or not before today's server day. Newest change first, each with "Until <day>" or "No end date". The text shows in the viewer's language. The other written languages are tabs, one tap away. When the viewer's language is not written, the board says so and shows the first written one. A language behind the newest one (D81's `basis`, `staleOf`) says "This translation may be behind the newest version. The other languages are one tap away." above its text. No author, no history.
3. **Start here.** See below. Under it, "Questions? Ask in #<channel> on the alliance's Discord." with a link to the Discord server (`https://discord.com/channels/<server id>`).
   - The channel name is the `members` channel's `name` in `WORKSPACE_DISCORD_WEBHOOKS` (D102), the same variable the notice publish uses, so no new setting was needed. For the OGs that is `guides-and-beyond` (owner, issue 331).
   - Without that entry the line is left out.

**What it never shows** (issue 331's no-gos, D75): officers' names or data, roster fields, statuses, notes, member facts, per-member lists, "my stats", rankings, online, coordinates, join date, avatars, caravan seats. The board has no public or unlisted link: every view goes through the sign-in. The response is `private, no-store`, and the `/w` layout's static metadata (D73) holds.

**Start here** (`start_here`, migration 0031; `lib/private/start-here.ts`; `/w/[slug]/start-here`; `POST /api/w/[slug]/start-here`).

- One record per workspace. Officers edit it; members read it.
- Per language (en, pt-BR, fr) it holds three texts: "Words we use" (the glossary, up to 4,000 characters), "Alliance rules" (about 10 lines, up to 3,000) and "Who to ask" (up to 1,500).
- Each language is one field under issue 293's rule. A save names the version of each language it changes. A language another officer saved since is refused (409), with who saved it and when, and nothing is written. Two officers saving different languages both keep their change. The save locks the record's row.
- It starts empty: the board says "The officers have not written this yet." until an officer writes it.
- **Translate** (owner, 2026-11-17), as in the notices editor (D81): "Translate to …" sends each part of the language in view that has text through the notices' draft route (`POST /api/w/[slug]/notices/draft`, `kind: "translate"`) into the other two languages. Each translated language becomes a draft in its fields, marked "Draft from Translate, not saved", with Accept and Undo and "Partly untranslated, please check." when it came back so. Nothing is saved until Save. A part over the translator's 3,000 characters (`DRAFT_LIMIT`) is not sent, and the editor says so. Without `GROQ_API_KEY` the button is off and says why. Tests and the e2e use a stand-in for Groq; no real call.

**Officers' way in.** "See what members see" sits under the Calendar's views (Week · Caravans · Notices · Thefts), where the "for members" switches are set. On the board, an officer sees "You are seeing what members see." with "Back to the Officers' Desk" and "Edit Start here".

**Words changed.**

- The notice editor's "Show to members" help, "Members cannot see notices yet. Turn this on to have it ready.", now reads "Members see it on their board, with its end date. Leave it off for leadership plans like KvK." (PT and FR to match).
- The Calendar's "Members can see this" help loses "(coming soon)".
- The sign-in lead no longer says "For the alliance's leadership". It says members see this week's plan, the notices and Start here, and officers also get the Officers' Desk.
- "No access" for a blocked account said it "no longer has access to the Officers' Desk". A blocked member now sees it too, so it reads "This Discord account no longer has access to the alliance's pages here: the members' board or the Officers' Desk. Ask an R5 if this is a mistake." (PT and FR to match).
- No decision quoted these strings.

**Logs.** `w.sign_in` and `w.renewed` carry `member: 0|1`. Nothing else is logged by the board.

**Not built (later, issue 301):** a calendar feed, weekly thanks, "my EB/caravan line", self-report, Spanish, push.

**Persona panel round (2026-11-17, 11z; a new member, an adversarial reviewer, a copywriter).**

- **Preview.** An officer on the board sees a plum strip that stays at the top while scrolling: "Preview: this is what members see" and "Back to the Officers' Desk". The header reads "Previewing as a member", with no officer name, and a line says "Only events and notices marked for members are here." "Edit Start here" sits in the Start here section.
- **What the page is.** Under the title: "Your officers keep this page. New here? Start here ↓", the last part a jump to Start here. The "This week" heading under the title "This week in the alliance" is gone.
- **Language.** A block not in the viewer's language carries a tag on its card: "English only for now" (one language written) or "Not in Portuguese yet" (several). The tabs open on the viewer's language when it is written. In the editor, a part written in one language and empty in another shows "PT is missing “Who to ask”." under the tabs.
- **Times.** "15:00 your time (BRT) · 16:00 ST": the zone's short name in the viewer's language, from the browser (`Intl`, `timeZoneName: "short"`; English may read "GMT-3"). A notice an event links to says "See the event above for your time."
- **Links.** An event's link is labelled by where it goes: "Open in Discord" for discord.com, discord.gg or discordapp.com, otherwise "Open link (opens example.com)". The link to an event's notice reads "See notice".
- **Who to ask.** The editor's help says every member sees it and suggests roles or channels rather than one person. Names are not blocked: it is the officers' choice.
- **Copy.** Empty Start here: "Nothing here yet. Your officers are working on it." A notice with no end day: "Stays up until removed". Portuguese "Signed in as": "Você entrou como {name}" (the whole workspace). `/admin`: "Allowlist: empty".
- **`/admin` buttons.** "Sign out members only (officers stay signed in)" comes first, in the neutral style; "Sign out everyone, including me" second, in a danger style (D73 and D99 amended). The sheet names the count of member sessions open: "Sign out 2 members in /w/ogs? …" (`listWorkspaces` counts them with the open sessions).
- **Translate drafts.** Accept and Undo are full 44 px buttons beside "Draft from Translate, not saved"; the fields holding draft text are tinted and ringed in plum until accepted or undone. Each part is sent and placed back on its own; the same line in two fields in the earlier screenshots came from the test stand-in, which answered every text with one fixed sentence.

**Amendment (2026-11-17, 11z2, owner): one "Sign out users" button.** The two `/admin` buttons ("Sign out members only (officers stay signed in)" and "Sign out everyone, including me") are replaced by one button per workspace card, "Sign out users", in the neutral style.

- It opens a sheet that asks who: "Everyone (n)", "Officers only (n)", "Members only (n)" or "One person". The counts are people with an open session, not sessions; an option with nobody in it is off. "One person" lists each person with an open session in that workspace: their name (the name they chose, else Discord's) in `<bdi>`, officer or member (officer when any of their open sessions is an officer's), and "last seen", which is the latest `checked_at` of their open sessions (sign-in or Discord renewal, D99). Above 8 people the list gets a search field.
- "Next" leads to a confirm step that says what will happen with the count: "Sign out 3 members of /w/ogs?", "Sign out 1 officer of /w/ogs?", "Sign out all 5 people in /w/ogs?", or "Sign out Rook (officer)?". Each adds "This ends their sessions only. Nobody is blocked: whoever still belongs signs in with Discord again." Everyone and Officers only also say that the owner's `/admin` PIN is not a workspace session and stays unlocked, and that the owner's own Discord session in that workspace, if any, ends too.
- It is one route, `POST /api/admin/workspaces/sign-out {workspace_id, scope: "all" | "officers" | "members" | "user", user_id?}` under strict zod (`user_id` only and always with `"user"`), behind the PIN with the PIN's rate limits. `POST /api/admin/workspaces/sign-out-members` is gone. "One person" ends every session of that `workspace_users` row in that workspace; a user with no session in it (another workspace's user, or one already signed out) gets `404 no_session` and nothing ends. It ends sessions only and blocks nobody.
- The success line reads "Sessions ended: {n}." (sessions, so one person on two phones counts 2).

**Amendment (2026-11-17, 11z3, owner): a member role is required.** The owner's Discord server also holds people from other alliances and other game servers. New people wait in a sorting channel, and sorted OGs members get a role. "Anyone else who is in the workspace's Discord server gets a member session" let unsorted guests and other alliances read the board. That rule is replaced:

- **Member roles per workspace.** `workspaces.member_role_ids` (migration 0034, `text[]`, default empty), set on `/admin`'s workspace form beside the leadership role ids, with the same input (ids separated by commas or spaces) and the same check: snowflakes, at most 20, duplicates dropped. `POST /api/admin/workspaces` now takes `member_role_ids` (required, may be empty) under the same strict zod, behind the PIN.
- **Who gets in.** Officer: a leadership role or an allowlist entry that still runs, unchanged. Member: in the server **and** holding one of the workspace's member roles. Anyone else in the server is refused with `no_role`: "This Discord account doesn't have the alliance's member role yet. Once an officer gives it to you, sign in again." (PT and FR to match). An officer whose role was taken away, or whose allowlist entry ended, gets a member session only when they hold a member role.
- **No member role set: the board is closed.** Nobody gets a member session; someone in the server without a leadership role is refused with `board_closed`: "The members' board is not open yet. Your officers will say on Discord when it is." (PT and FR to match). A member session that is still open is not served (see below). The `/admin` card says "Members' board is off until you set a member role." and otherwise lists "Member role ids". After the migration every workspace starts closed.
- **Role re-check (replaces "There is no role check in between").** A member session keeps no Discord token, so there is no refresh path to reuse. The simplest safe choice: the board serves a member session for 24 hours after its role check (`CHECK_MS`, `requireBoard`). Past that it refuses with `expired`, and the page sends the browser through Discord silently (`prompt=none`), as D99 does for officers. A pass renews the same session in place; a member who lost the role gets the no-access page and the session is deleted (D99's renewal-or-out rule). A session that is past its check while the workspace has no member role takes the same trip and ends with `board_closed`. The 30-day cap (`MEMBER_SESSION_MS`) and the cookie stay.
- **Cost.** A member whose phone browser is not signed in to discord.com now sees Discord's sign-in page about once a day, the cost D105 first avoided. The owner chose privacy over that convenience.
- `no_role` is reached from the sign-in again, which D105 first said it was not.
- **Old member sessions are deleted (security review, PR 390).** Migration 0034 also runs `DELETE FROM "workspace_sessions" WHERE "tier" = 'member';`. A member session made under the old rule ("anyone in the server") would otherwise have been served for up to 24 hours after the owner set the role, with no role check. Officers stay signed in. Every member signs in again once a member role is set.
- **The `/admin` form loads the workspace.** Picking a workspace ("Editing /w/<slug>", or "New workspace"), or the alliance it belongs to, puts its current address, server id, leadership role ids and member role ids into the fields, so a save that changes one field keeps the others. A save that would empty the member roles of a workspace that has some asks first in a sheet: "This closes the members' board. Save anyway?"

**Amendment (2026-11-17, 11ae, owner, issue 404): names in an officer-written thank-you (D114).** "Nothing about any person" and "What it never shows" now have one exception: the weekly thank-you card an officer chose to put on the board. It shows the officer's own text (which names the people they thanked), its week and the officer's name as the signature. Never a value, a ranking, a comparison or who was left out. It stays until the next thanks or an officer's Take down; after a Take down the board renders as if none had been shared.

**Amendment (2026-11-17, 11ah, D116): the editor and the week.** The Start here editor is built on the notices editor's parts (language tabs with their state, out-of-date marks with "Update from …" and "Keep as is", Translate and Improve writing, the draft's mark with Accept and Undo as 44 px chips, the sticky save bar); the full-size Accept and Undo above are replaced. "This week" is a strip of seven days over a card per day with events, each time first on the viewer's clock with server time under it; "Times are in your time zone, with server time (ST) beside them." now reads "Your own time comes first, with server time (ST) under it." See D116.

- Amendment (2026-11-18, 11ak, issue 419, D119): a notice on the board shows its picture, if it has one, through `/img/notice/[id]`, which serves a member only while the board shows that notice.

- Amendment (2026-11-21, issue 487, D142): "my stats" is no longer a no-go for the member's own data. A member whose "This is me" link an officer approved sees their own page (`/w/[slug]/board/me`): progress (might and kills), squads, and where they are needed; their daily quest points, coins and donations wait for the owner (D142). Nothing about any other person, no ranking or comparison, and no officers' notes, facts or statuses. The board links to it and reads nothing new.

**Amendment 2026-11-22 (issue 585 batch 4, slice S1; personas under the owner's standing approval, `.specs/features/585-words/plan.md`): one way to write dates, times and zones.** The board's list of the coming days is titled "Next 7 days in the alliance" (PT "Os próximos 7 dias da aliança", FR "Les 7 prochains jours de l’alliance"; it read "This week in the alliance") and its section "Next 7 days": "This week" now always means the game week, Monday to Sunday, as on Me. The days shown are unchanged (today and the six after it). The viewer's zone is written by its offset at that instant: "15:00 your time (UTC−3) · 16:00 ST", never the browser's short name ("BRT", "GMT", "GMT-3"); PT reads "seu horário" (it read "sua hora").

**Amendment 2026-11-22 (owner, issue 301, D154): self-report is built.** "Not built (later, issue 301): … self-report" no longer holds for one part: a member whose link an officer approved tells their officers their own Alliance Duel tech, time zone and languages from their own page. The board itself is unchanged and shows nothing about any person. What a member sends is kept apart from the officers' member facts until an officer puts it on the card (D154). The rest of that list (a calendar feed, weekly thanks, "my EB/caravan line", Spanish, push, an away note or a theft from a member) is still not built.

**Amendment 2026-11-28 (issue 907): the board's header is one row with an account sheet.** The board and a member's own page have the desk's header: the workspace's icon, the board's name, the alliance's tag and the account button. The sheet has the member's name, the alliance, the language, the theme (new on the board; the site's `theme` cookie) and Sign out. An officer's preview still names no officer and has no Sign out; "Previewing as a member" is after the tag. The sheet gets no officer row or word, in a preview either; Alliance settings stays behind `requireWorkspace`, which sends a member's session to the board.

**Amendment 2026-11-30 (D177, owner decision on issue 1054).** The member session is no longer the only way to the board's week and notices: the alliance link (`/w/[slug]/link`, D177) shows those two sections, read-only and with no sign-in, to anyone with the workspace's current link secret. Everything else on the board (the thanks card, Start here, a member's own page) stays behind the member session.

**Amendment 2026-12-02 (D181, issue 1004): a third tier.** A session's tier can also be `read_only`, from an /admin allowlist entry with the read-only seat. It opens the desk and the board as an officer's session does, for reads only: the doors refuse it every write and export.

**Amendment 2026-12-04 (issue 1224):** the site variable `WORKSPACE_DISCORD_WEBHOOKS` is removed (D129 amendment 2026-12-04, issue 1224). The members' channel name comes from the `members` webhook the workspace saved in Alliance settings → Discord (D129); with none saved, no channel is named.
