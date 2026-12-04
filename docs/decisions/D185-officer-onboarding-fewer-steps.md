## D185 — Officer onboarding with fewer steps: no second Discord page to create roles, Approve needs no sending, and a ready message for an invite (2026-12-04, persona panel for the orchestrator, issue #1237; amends D130, D101)

Why: the owner (issue #1237, 2026-12-04) wants a new alliance's officers on the Officers' Desk with fewer manual steps. The step named was: create an invite on /admin, copy the link, find the R5 or R4 in the game or on Discord, and paste and send it by hand.

**Options compared.** A persona panel compared them: the owner; a new R4 on a 360 px phone who is not a native English speaker; product strategy; security and privacy; and an adversarial reviewer.

- **The bot DMs the invite to a Discord user the owner picks.** Dropped. A bot cannot DM a user it shares no server with: Discord error 50278, "Cannot send messages to this user due to having no mutual guilds" (discord/discord-api-docs, `developers/topics/opcodes-and-status-codes.mdx`, commit `0a2391b7`, 2026-12-02). The bot is only in the servers of alliances that already have a Desk, so the DM would fail for nearly every new alliance. The owner would still have to find the person's Discord user id. Discord's Create DM docs also say "DMs should generally be initiated by a user action". A mistyped id would hand a Desk opener to a stranger, and the secret would sit in the DM history.
- **A user-installed app.** Dropped. User Install is off by default, and turning it on is a Developer Portal setting. The person must install the app before it can DM them, so someone has to send them a link first anyway.
- **"Set up first, approve last".** Dropped for now. The R4 would do every step from the request, and the owner's tap would open the Desk. It means a new state machine, and the bot would act in a server for someone not yet approved.
- **A request link on each alliance's public page.** A follow-up, below.

**What changes.**

1. **No second Discord page to create the roles** (`/w/invite` step 4). "Allow LAPTracker to create roles" is gone. It opened a second Discord install page with `ROLES_PERMISSIONS`, which since D129's amendment of 2026-11-28 is the same number as step 3's `BOT_PERMISSIONS` (`309506083840`, Manage Roles included). It asked for nothing new. "Create the roles" is now the only tap. `ROLES_PERMISSIONS`, the view's `rolesInstallUrl` and `installUrl`'s permissions argument are removed. On a phone, inside Discord's own browser, this saves one Discord page and one tab to find the way back from.
2. **A server whose bot came before Manage Roles.** Such a server gets Discord's 403 at "Create the roles". The page then says: "Discord said no: LAPTracker may not create roles in this server yet. Tap Add LAPTracker to Discord below, pick Authorize, then tap Create the roles again. Or create the roles in Discord, then tap Reload the roles." Under that line it shows step 3's own install link, for this server only, with `disable_guild_select`.
3. **The step 3 tip says what Discord's page shows.** It now reads "LAPTracker can see channels, send messages, open threads and manage roles. It needs no admin rights."
4. **Approve needs no sending.** After "Approve and make the link", /admin says: "Approved: [TAG] Name. They see Continue when they open their request page again. If they have not opened the Desk in a few days, send them the link: it works once, until <date>. This page shows it only now." The link is behind "Show the link", closed. The request path (D130) needs nothing from the owner after the tap: the requester's "Continue" opens the same invite with their status secret.
5. **"Copy the message"** sits next to "Copy the link" in both answers. It copies one English message with the alliance, the link and its end date: "Hello! [TAG] Name is invited to the Officers' Desk on LAPTracker, a free private page for your alliance's leadership. / Open this link and sign in with Discord: <link> / It works once, until <date>." The owner no longer writes the message by hand. /admin is English only (D48).

**Steps before and after** (a step is a tap or a Discord page that needs an action):

| Who, path                    | Before                                                                                                                                                                  | After                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Owner, invites an alliance   | open /admin, pick the alliance and create, copy, find the R4, paste and write the message, check later (6)                                                              | the same with copy and writing as one tap (5)                |
| Owner, answers a request     | the Discord line, open /admin, approve, copy, find, send (6)                                                                                                            | the Discord line, open /admin, approve (3)                   |
| R4, creating the roles       | open link, Sign in, Discord page, pick server, Add LAPTracker, Discord page, I added it, Allow, Discord page, come back, Create the roles, Open our Officers' Desk (12) | the same without Allow, its Discord page and coming back (9) |
| R4, picking roles that exist | 9                                                                                                                                                                       | 9                                                            |

**What does not change.**

- The owner approves before any Desk exists.
- D130's leadership-role rule and its allowlisted first officer.
- The invite secret: it works once, is stored only as its sha256, travels as a cookie and is compared with `timingSafeEqual`.
- The sign-in scopes `identify guilds`, and the bot's permissions `309506083840`. No Discord permission or scope is added.
- Roles created with `permissions: "0"`, so the member role passes D180.
- Every rate limit: 30 steps per invite per 15 minutes, 3 requests a day per address and 30 for the site.
- No new route and no new Discord call. No private roster field anywhere.

**Owner steps.** None. No Discord Developer Portal or Vercel change.

**Tests** (one per behaviour):

- `app/(private)/_ui/InviteRoles.test.ts`: Create them here sends her to no second Discord page before Create the roles.
- `app/_ui/admin/InvitesCard.test.ts`: the message names the alliance, the link and its end date; after Approve the box says they continue on their own and folds the link; after Create the invite link the link shows at once with Copy the message.

The install link after a refusal is shown in the local browser run of the PR (handoff).

**Follow-ups** (not done here):

- **A request link on each alliance's public page**, with the alliance already picked (`/w/request?alliance=<id>`). It is public copy in every public language and needs a D91 flag. Before it ships, guard against spam: limit requests per alliance, or watch the site's 30 a day.
- **A way to tell the requester they were approved**, only if requests stall. Today they have no account and give no Discord id.
- **"Set up first, approve last"**, if the number of alliances grows.
- **Web Share on the owner's answer box**, if the owner works from a phone.
- **The /admin answer box sits under "Invite an alliance"**, even after Approve on a request higher up the card. It is as before.
