# LAPTracker: admin guide

This is the guide for the alliance admin. It covers what the tool does, what happens on a Saturday, what each Discord message means, and where to look when something is wrong. Developers and the maintainer: see [CONTRIBUTING.md](CONTRIBUTING.md).

## What it does

LAPTracker records the Might and Kills of the 20 tracked alliances on server 325, twice for each Saturday event: once before the event (**Before**) and once after it (**After**). Every recording is kept, so you can compare any two events.

- **Might** is the alliance's total power.
- **Kills** is the total of its members' kills.

The numbers come from the game's data service (lastasylumtracker.com). Nobody types them in.

Three places show the results:

- **The public site.** The front page shows the newest event's table. Each event has its own page, and each alliance and player has a page. Members can read the site in 18 languages. The gear icon in the header sets the language, the theme, whether times are shown in server time or the viewer's own time, and the date order.
- **The public Discord channel.** One message per event, updated after the After snapshot.
- **The admin Discord channel.** Detailed messages for each run, the weekly check, and problems. Admin pages and Discord messages stay in English, in server time.

## The Saturday timeline

All times are **server time**, the clock the game shows. The times below are the documented setup. `/admin` → **Schedule** shows the times in use.

| When (server time)         | What happens by itself                                                                                                                                                                                  | What you do                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Friday 18:00               | A practice run (rehearsal) starts. Its verdict arrives in the admin channel about 50 minutes later.                                                                                                     | Read the verdict. If it says ✗ Fail, tell the maintainer before Saturday.                     |
| Friday 20:00               | The weekly check posts to the admin channel: requests left, database size, and the next Before and After times.                                                                                         | Check that the next times are right.                                                          |
| Friday 22:00               | The daily request count resets (midnight UTC).                                                                                                                                                          | Nothing.                                                                                      |
| Saturday 10:00             | The **Before** snapshot starts at the first scheduler check after this time. The scheduler checks every 15 minutes.                                                                                     | Watch the admin channel. See the messages below.                                              |
| Saturday, during the event | Nothing.                                                                                                                                                                                                | Note in the game when the event starts and ends (server time).                                |
| Saturday 14:00             | The **After** snapshot starts the same way.                                                                                                                                                             | Watch the channel. Check that the event had ended before this time.                           |
| Every day 23:37            | The daily roster read for member history (21 requests), Saturdays too, before the game's daily counters reset at 00:00. If it falls short, the 23:52 check reads the missing alliances again by itself. | Only if the admin channel says it fell short after 23:52: **Retry** on `/admin` before 23:58. |

A snapshot starts at the first check after its due time, so it can start up to 15 minutes late. Saturday's times fall on the quarter hour, so they should start within seconds of their due time.

A snapshot takes about 10 seconds and uses 21 of the day's requests: one check and one for each alliance. On the practice run of 2026-11-05 (event 8) the two snapshots took 10.0 and 9.6 seconds and used 21 requests each, 42 for the practice run. Each alliance read took between 1.2 and 2.4 seconds.

## What the Discord messages mean

### Public channel

| Message                                             | Meaning                                                                                              |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| ✓ **Last updated at …**                             | The snapshot is complete. All 20 alliances have fresh numbers.                                       |
| ⚠ **Last updated at …**, with a line `○ n stale: …` | Partly done. The named alliances have numbers but no change figure (see [stale](#what-stale-means)). |
| ✗ **Last update failed at …**                       | Nothing was recorded. The admin channel says why.                                                    |

The rest of the message:

- `Before snapshot done at …`: on the After message, so the whole event is in one place.
- `n/20 alliances`: how many alliances have fresh numbers.
- `Might ▲` and `Kills ▲`: the three biggest gains of the event.
- `Next update at …`: when the next snapshot is due.
- On a manual round, the first line is `Manual round: <name>. Not a Saturday event.`

### Admin channel

| Message                                                      | Meaning                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[rehearsal]` in front                                       | A practice run on a test event. Not shown publicly.                                                                                                                                                                                                                                                                                                                                     |
| `[manual]` in front                                          | A round you started by hand.                                                                                                                                                                                                                                                                                                                                                            |
| ✓ / ⚠ / ✗ **Before snapshot: done / partly done / failed**   | The result of that snapshot.                                                                                                                                                                                                                                                                                                                                                            |
| `due Sat, 11/07/2026, 10:00 server time · started +4 min`    | When it was due and how late it started. A few minutes late is normal.                                                                                                                                                                                                                                                                                                                  |
| `12 calls · 988 requests left · 10.9 s`                      | Requests used, requests left today, and how long it took.                                                                                                                                                                                                                                                                                                                               |
| `error: …`                                                   | The whole run failed or stopped early.                                                                                                                                                                                                                                                                                                                                                  |
| `✗ failed [TAG] Name: …`                                     | One alliance could not be read.                                                                                                                                                                                                                                                                                                                                                         |
| `○ stale [TAG] Name`                                         | One alliance was read, but its data was not fresh.                                                                                                                                                                                                                                                                                                                                      |
| `run_logs write failures: n`                                 | Some log lines of the run were not saved, so its run log is incomplete. Check `/admin/errors`.                                                                                                                                                                                                                                                                                          |
| `[Run 42 ↗]`                                                 | Opens the run's page.                                                                                                                                                                                                                                                                                                                                                                   |
| `✓ Pass` / `✗ Fail` with checks                              | The practice run's verdict, one line per check (listed below).                                                                                                                                                                                                                                                                                                                          |
| `skipped · …: reason`                                        | A scheduled practice run did not start. The reason follows.                                                                                                                                                                                                                                                                                                                             |
| `✓ Weekly API quota check`                                   | The Friday check. ⚠ next to the requests or the database size means it is low or large. A line `Might unchanged ≥ 7 daily reads: N · Lost might ≥ 5 %: M` counts the members on the two lists for OGs (the unchanged list shows as a reason in the workspace's Members tab; the lost list has no screen since 2026-11-17); it has no names and is left out until OGs has 7 daily reads. |
| `🔒 PIN entry is locked`                                     | Too many wrong PINs. Wait an hour. Scheduled snapshots still run.                                                                                                                                                                                                                                                                                                                       |
| `✗ App error on …`                                           | A page or action broke; after `—`, the first line of the error's own message. See `/admin/errors` for the rest. At most one such message an hour while errors continue.                                                                                                                                                                                                                 |
| ✗ / ⚠ **Daily roster read 2026-11-12: failed / partly done** | The end-of-day roster read for member history (23:37, or its automatic retry at 23:52) fell short. Not sent when it is done.                                                                                                                                                                                                                                                            |
| `✗ v1 TimeoutError (12): [NSE], …`                           | The alliances that were not read, one line per reason. `not fetched: deadline` means the read stopped before reaching them.                                                                                                                                                                                                                                                             |
| `↳ …`                                                        | Under each reason: what it means and what to do.                                                                                                                                                                                                                                                                                                                                        |
| `[Retry on /admin ↗]` / `[Daily reads ↗]`                    | Open `/admin` and press **Retry**. A partly done day also links the runs list, to see what failed.                                                                                                                                                                                                                                                                                      |

The practice run's verdict has six checks: both snapshots complete; every alliance fresh in both; the game's data moved forward for every alliance; the requests used equal the drop in the daily count; each run under 120 seconds; both snapshots started within 45 minutes of their due time.

### What to do on ⚠ or ✗

**⚠ Partly done.** Some alliances are stale or failed. The admin message lists them. Usually nothing needs doing: the other alliances' numbers are fine, and the stale rows show no change. If the missing numbers matter, tell the maintainer. Where it is still allowed (see **Origin of the Curse has two windows** below for its limits), pressing Before or After again reads the failed alliances again, and the ones the run never reached; the alliances already read are kept as they are. If some alliances are stale, `/admin` first asks whether to read those again too. Once the event has started, a Before's stale alliances can't be read again, **but failed or missing ones can**. Their numbers then include the event's own kills, and the snapshot can still be saved as done. **Don't press Before after the event has started.** A re-read costs about one request per alliance it reads, plus one, and helps only if the game's data has updated since.

If the error line says **deadline**, the game's data service answered too slowly and the run stopped at 100 seconds. The public site shows a _Game data is delayed_ banner while this lasts. Wait, then press by hand, if that is still allowed.

**✗ Failed.** Open the run in `/admin/runs` and read the `error` line:

- **quota:** too few requests are left today. Do not press again. The count resets at midnight UTC.
- **`MAX_UPSTREAM_CALLS reached`:** the run used its safety cap of 120 requests. Tell the maintainer.
- **Anything else:** check the banner on the site. If the game data service is not answering, wait and try again later, if that is still allowed.

A run that ends partly done or failed also posts its own new message in the admin channel, below the event's message. An edit does not notify anyone, so check the admin channel after each snapshot.

If no message at all arrives within 20 minutes of a due time, open `/admin/runs`. If the run is not there, press the snapshot by hand (below). If it still does not run, tell the maintainer: the scheduler may have stopped.

## What "stale" means

The table compares Before and After for each alliance. An alliance is **fresh** when the game's data for it was updated within 20 minutes of the snapshot. Otherwise it is **stale**: the snapshot could not prove that the numbers are current.

On the table:

- **Fresh** rows have no mark. Their numbers and change are shown.
- **○ Stale**: the numbers are shown, but the change is left blank. Do not compare a stale alliance with anything.
- **✗ Failed**: the alliance could not be read at all.
- **– No data**: nothing was recorded for this alliance.

The stale and failed marks also appear on the time at the top of each column, so you can see which side of the event is affected.

A snapshot with any stale or failed alliance is **partly done** (⚠), never complete (✓).

## Running a snapshot by hand

Use this when the scheduler did not run, or to record a Before snapshot early on a weekday.

1. Open `/admin` and enter the admin PIN. The session lasts 7 days; **Log out** in the admin menu ends it sooner. When the PIN has been changed, every open `/admin` page logs itself out within about 20 seconds of the new PIN going live (the next deployment), with "The admin PIN has changed. Enter the new PIN to see this page."; enter the new one.
2. Under **Run something now**, press **Before** or **After**.
3. Read the confirmation (it names the cost) and confirm.
4. The page shows **A run is in progress** and checks every few seconds. It closes within about 100 seconds. The result appears at the top: ✓ done, ⚠ partly done or ✗ failed, with the requests used, the stale count and the failed count.

Things to know:

- **The Saturday event refuses a snapshot before its due time** ("Not due until …"). That is deliberate. Weekday practice goes in a manual round (below).
- **If that snapshot is already done**, the page asks _"This snapshot is already done. Take it again?"_ Everything saved in that snapshot is deleted before the new read starts. If that read fails, the deleted numbers can be lost for good. Say yes only if the saved data is wrong and you can lose it.
- **Manual round.** For a test on a weekday: **Start a manual round** on `/admin`. Give it a name, choose who can see it, and whether it posts to the public channel. Then press its Before and After buttons. A manual round has no schedule and does not affect Saturday's comparisons unless you choose "history".
- **Rename.** **Rename** next to the current event on `/admin` changes its name on the public pages. You can rename the Saturday event from a day before its Before snapshot. Discord messages already sent keep the old name.
- **Daily roster read fell short.** The read runs at 23:37 server time. If it fails or closes partly done, the 23:52 check reads again, by itself, only the alliances that have no roster for the day (one request plus one per alliance; once a day). When today's read still failed or closed partly done (for example the game's data service timed out for some alliances), `/admin` shows it under **Run something now** with a **Retry** button. It reads every roster again and costs about 21 requests. A roster already read today is replaced only by a new read that worked; if one could not be read again, it stays, the day stays partly done with that alliance marked stale, and **Retry** stays. It only appears while today's read is failed or partly done, or when it started and never finished; a past day cannot be read again. Press **Retry** before 23:58: from then on a read could run past 00:00, so the card goes away and **Retry** answers "Too close to the server reset (00:00). This day keeps its gap." That day stays without the missing rosters.
- **Origin of the Curse has two windows.** The scheduler runs each window's Before and After by itself. On `/admin`, **Before** and **After** always mean **window 1**, so they cannot run or repair window 2. If window 2's Before or After is missing or failed, do not press either button: tell the maintainer. Nothing can recover a reading that was missed.
  - **45 minutes for every snapshot:** in an event with several windows, a Before or After can be taken, or taken again, only up to 45 minutes after it is due (`SNAPSHOT_WINDOW_MIN`). For Origin of the Curse's window 1 that is until 00:45 for the Before and 01:30 for the After, server time. After that, `/admin` says it is too late, even for a first or forced run, and no saved reading changes. A missing or incomplete reading then can't be recovered. Taking a saved snapshot again deletes its numbers first, so if the new read fails and the limit passes, they are lost. Check with the maintainer before you accept **Take it again?** or **Read them again?** for these events. `/admin` says what is deleted before you accept. The same limit applies to the scheduler, in both windows: if it can't begin a reading within 45 minutes, that window has no reading for that phase. Before an Origin of the Curse, check that **Schedule** on `/admin` shows 45 minutes. If it doesn't, ask the owner. KvK, other one-window events and manual rounds have no such limit.
  - **Window 1's After:** the 45-minute limit above normally comes first. This rule also applies, and the stricter one wins. Press it only before window 2's Before is due (12:15 server time). From then on, a first After is refused ("Window 1 has no End, and window 2 has begun"), because it would also count window 2's kills. Retries and forced runs are refused too ("Window 2 has begun, so window 1's End can't be taken again"). A run still reading at that time keeps only what it read before it. (The owner approved when runs may start. This cut-off was added by the orchestrator, and with today's times it can't happen, because this After can't start after 01:30.) In the last 5 minutes before that time, do not take a saved After again: it deletes the saved numbers first and may not have time to read them all.
  - **A missing window:** if a window has no usable Before or After and it can't be taken any more, the public pages and **Needs you** on `/admin` say so, for window 2 too. They also say when a reading is incomplete or was interrupted. A reading is interrupted when its run was killed after it saved some or all of its alliances. Nothing is called missing or interrupted before its limit. After the limit, a run that began in time counts as still reading for 150 seconds from its start. A run that takes longer can be called missing or interrupted while it is still reading. If it then saves everything, the note goes away. The event's Discord message says so only if it was already known when that message was posted or last changed. If window 2's After **never ran**, no message is sent or changed. If it ran and failed, the usual failure messages are sent: the public message is changed (or posted, if there is none), and the admin channel is told. If it was killed, the final messages may be missing. With a missing window, the figures do not cover the whole event. With an incomplete or interrupted reading, some figures can be blank or leave out part of the event.
- **Practice run.** **Rehearse** runs a practice event with the full checks. It costs about 45 requests and takes about 50 minutes.
- **GitHub, if `/admin` is not reachable.** On the repository, open Actions → **tick** → **Run workflow**, and pick `before` or `after`.

## Where to look when something breaks

| Page                      | What it shows                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/admin`                  | Four sections. **Status**: the requests left (OK, Low under 900, or Unknown), what is running, the next scheduled run, and the last result. **Run something now**: the buttons, each with its cost. **Last rehearsal**: the verdict and its checks. **Schedule**: the times in use, read only.                                                                                                     |
| `/admin/runs`             | Every snapshot run and every daily roster read, newest first. A snapshot run is titled by its event's name; practice runs are marked `[rehearsal]`. Each row shows start, finish, duration, requests used and requests left. A run that stopped at the deadline is marked. **All**, **Events** and **Daily reads** filter the list. Open any row: a snapshot run or a daily read has its own page. |
| `/admin/runs/daily/[day]` | One daily roster read: why it stopped and the alliances that failed, by reason, with what each reason means and what to do; **Details** shows what the game's API answered. Then the same **Upstream calls** table and **Log** as a snapshot run. Reads from before 2026-11-12 have no calls or log.                                                                                               |
| `/admin/runs/[id]`        | One run: an **Upstream calls** table (each request, its seconds, its HTTP status, whether it was cached and how many retries it needed), then the **Log**. A failed call's line says what the error means and what to do; **Details** shows the game's API answer (status, headers, the start of the body, or how long it waited). Start here to find out why a run failed or was partial.         |
| `/admin/errors`           | Problems on the site itself (a page or action that broke), grouped by message, with a count, what it means and what to do. **Details** shows the error's own message, its cause and where in the code it broke: send that to the maintainer. "Nothing has broken" means there are none.                                                                                                            |
| The public banner         | _Game data is delayed_: the game's data service has not answered for the last attempt. The numbers may be out of date.                                                                                                                                                                                                                                                                             |

The header of `/admin` shows a small candle: it is lit while a run is in progress.

Read `/admin/runs` first, then the run's page, then `/admin/errors`. If the reason is still unclear, send the run's number (for example "Run 42") to the maintainer.

## Requests: the daily quota rules

- The game's data service allows **1,000 requests per day**. The day resets at midnight UTC, which is **22:00 on Friday** in server time.
- **Every request counts**, including ones that fail. A snapshot uses 21 requests: one check and one for each of the 20 alliances.
- **Retries** happen only for temporary errors (502, 503 and 504), up to three retries per request. One run may use at most 120 requests in total.
- **A run refuses to start** if fewer than 50 requests are left. That leaves room for the other snapshot of the day.
- **Too many requests (429)** stops the run at once. Tell the maintainer.
- **The weekly check** on Friday at 20:00 warns when fewer than 900 requests are left. `/admin` shows the same warning under Status.
- **Do not press repeatedly.** Each press spends requests. Wait for the message first.
- **The Friday practice run** (about 45 requests, 18:00 server time) is spent before the midnight UTC reset, so it does not reduce Saturday's budget. The Saturday pair (42) fits easily in the day.
- **The daily roster read** (21 requests at 23:37 server time; on a bad day the 23:52 retry adds one request plus one per missing alliance) falls after the midnight UTC reset, so it counts on the next UTC day: Friday's read is spent from Saturday's count. It starts only if enough requests are left to keep a whole snapshot's reserve, so the Saturday snapshots keep theirs.
- **If the count is lower than the admin channel expects**, someone else may be using the same key. Tell the maintainer.

## Workspace setup

The workspace is an alliance's private area, the Officers' Desk, at `/w/<address>` (decisions D71 and D73). The alliance's leadership signs in with Discord. Do these steps once. They need no deploy, except setting the two values in step 3.

1. **Create the Discord application.** Go to https://discord.com/developers/applications, sign in with your Discord account, press **New Application** and name it `LAPTracker`.
2. **OAuth2 settings.** In the application, open **OAuth2**. Under **Redirects**, add these two addresses exactly as written and press **Save Changes**:
   - `https://laptracker-inky.vercel.app/api/w/auth/callback` (production);
   - `http://localhost:3000/api/w/auth/callback` (your computer, with `pnpm dev`).

   Sign-in asks Discord for two scopes, `identify` and `guilds.members.read`: the person's name, and their roles in the alliance's server. There is no bot. Do not add a bot or bot permissions.

3. **The two values in Vercel.** On the same **OAuth2** page, copy the **Client ID**, then press **Reset Secret** and copy the **Client Secret**. In Vercel, open the project, then **Settings → Environment Variables**, and add them for **Production**:
   - `DISCORD_CLIENT_ID`: the Client ID (a number of 17 to 20 digits);
   - `DISCORD_CLIENT_SECRET`: the Client Secret.

   Redeploy so they take effect. The secret goes only into Vercel (and your own `.env.local` for local work). Never paste it in Discord, an issue or a chat. Without these two values the site still works, and **Sign in with Discord** on `/w/<address>` answers that sign-in is not set up yet.

4. **The alliance's Discord server id and leadership role ids.** In Discord, turn on **User Settings → Advanced → Developer Mode**. Then:
   - right-click the alliance's server icon → **Copy Server ID**;
   - open **Server Settings → Roles**, right-click each leadership role (for OGs: R4 and R5, or one role that both have) → **Copy Role ID**.

   If you do not administer the server, ask whoever does to send you these numbers. They are not secret. For OGs: server `1544808864262914060`, role "Mesa dos oficiais" `1571951836724990113`.

5. **Register the workspace on `/admin`.** Unlock `/admin` with the PIN. In **Workspaces → Add or edit a workspace**, pick the alliance (OGs), paste the server id and the role ids (several are separated by commas), type the address `ogs`, and press **Save workspace**. Saving again for the same alliance edits it.
6. **The address officers use:** `https://laptracker-inky.vercel.app/w/ogs`. To put it on a phone's home screen: on iPhone, open it in Safari, press **Share → Add to Home Screen**; on Android, open it in Chrome, press **⋮ → Add to Home screen**.
7. **Local work.** Put `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` in `.env.local`, run `pnpm dev` on port 3000, and register the workspace on your local `/admin` the same way.

**Troubleshooting**

- **"No access"** says why. "Not in the alliance's Discord server": the person signed in with another Discord account, or has not joined the server. "No leadership role": give them the role in Discord, then they sign in again. "Access was for a limited time": their allowlist date has passed.
- **Someone without the role needs access** (for example a helper for a week): on `/admin`, **Workspaces → Add to the allowlist**, pick the workspace, paste their Discord user id (right-click their name in Discord → **Copy User ID**) and a date. They are let in until the end of that date (UTC).
- **Sign everyone out** (a role was removed, or a phone was lost): on `/admin`, **Workspaces → Sign out everyone in this workspace**. Each officer signs in with Discord again. A session also ends by itself after 24 hours; Discord then checks the role again without asking the officer anything.
- **"Sign-in is not set up yet"**: `DISCORD_CLIENT_ID` or `DISCORD_CLIENT_SECRET` is missing in Vercel, or the deploy after adding them has not happened.
- **Discord says "Invalid OAuth2 redirect_uri"**: the redirect in step 2 differs from the address the site is on. It must match exactly, including `https` and `/api/w/auth/callback`.

## Analytics, session replay and errors (PostHog)

Production sends page views, a few workspace events, browser and server errors and session replays to PostHog's US cloud (decisions D77 and D115). Vercel Web Analytics and Speed Insights (D36) keep running beside it.

- **On or off.** It runs only on the production deployment, and only when the Vercel variable `POSTHOG_KEY` (the PostHog project API key) is set. Previews, `pnpm dev` and tests send nothing. To turn it off, remove `POSTHOG_KEY` in Vercel and redeploy.
- **What is recorded.** Every page. Public pages are replayed in one page load of four, with their text readable. The workspace (`/w/...`) and `/admin` are always replayed, with every text, image and form field hidden. Every typed value is hidden everywhere. No cookie, no storage, no IP, no names of the people who sign in.
- **Where to look.** https://us.posthog.com, project 741657: **Web analytics** for page views, **Session replay** for recordings (filter by the `area` property: `public`, `workspace` or `admin`), **Error tracking** for browser and server errors. A server error carries its message and stack frames with private roster values and query parameters removed; one our code caught is marked `handled`. `/admin` → App errors keeps the last 30 days as a fallback.
- **Free plan.** 1M events, 5,000 recordings and 100,000 errors a month. Past a limit PostHog stops collecting until the next month; the site is not affected.

## Words used on the site

- **Event**: one weekly event, a scheduled event normally on Saturday. It is named by its title, or by its date until the owner names it.
- **Snapshot**: one recording of the 20 alliances, Before or After.
- **Before, After**: the two snapshots of an event.
- **Might**: an alliance's total power.
- **Kills**: the total kills of its members.
- **Delta** or **change**: the After number minus the Before number, for one alliance.
- **\***, after a change: the total fell and at least one member left, so part of the fall comes from people leaving. It appears on Might and Kills.
- **Fresh, stale**: see [What "stale" means](#what-stale-means).
- **Manual round**: a round you run by hand, outside the Saturday schedule.
