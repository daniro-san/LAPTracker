# feat/1237-officer-onboarding — fewer steps to get a new alliance's officers on the Desk (issue #1237)

## Built

- **`/w/invite` step 4** no longer has "Allow LAPTracker to create roles". That button opened a second Discord install page with `ROLES_PERMISSIONS`. Since D129's amendment of 2026-11-28 that number equals step 3's `BOT_PERMISSIONS` (`309506083840`, Manage Roles included). "Create the roles" is now the only tap.
- **Removed with it:** `ROLES_PERMISSIONS`, the view's `rolesInstallUrl`, and `installUrl`'s permissions argument.
- **When Discord refuses the create** (403, a server whose bot was added before it asked for Manage Roles): step 3's own install link ("Add LAPTracker to Discord") shows under the refusal line.
- **Words changed** in EN, PT-BR, FR and RU: the step 3 tip now names "manage roles"; the no-roles line, the create lead and the refusal line drop the Allow step. `invite.create.allow` is deleted. The desk stamps are refreshed.
- **/admin → New alliances, after Approve:** the answer box says "Approved: [TAG] Name. They see Continue when they open their request page again…". The link waits behind a closed "Show the link".
- **"Copy the message"** in both answers (Approve and Create the invite link): one English message with the alliance, the link and its end date. "Copy the link" stays.
- **Rebased on #1240 (issue 1232)**, which rewrote step 4's no-roles line and moved the Reload refusal into step 4. Its wording is kept, without the Allow step, in all four languages.
- **Decisions:** D185 is the new decision (renumbered from D184, which #1225 takes). D130 and D101 get dated amendments.

## Decisions

- **D185** records the persona panel's comparison of the options and its choice: the owner, a new R4 on a 360 px phone who is not a native English speaker, product strategy, security and privacy, and an adversarial reviewer.
- **The bot DM was dropped.** Discord refuses a DM with no shared server (error 50278, discord-api-docs `opcodes-and-status-codes.mdx` at `0a2391b7`), and a new alliance's R4 shares none with the bot.
- **The user-installed app was dropped.** It needs a portal change, and first contact is circular: someone must send the install link first.
- **"Set up first, approve last" was dropped for now:** too large.

## Deviations

- **The task named only "Copy" for the owner.** The panel kept "Copy the message", a clipboard text, rather than Web Share, because /admin is mostly used on a computer.
- **The request link on the public alliance page is not built** (panel: a follow-up). It needs public copy in every language and a D91 flag.

## Verified

- `pnpm vitest related --run` on the changed files, through heavy.sh: 316 files, 2369 tests passed, exit 0.
- **New tests, each failed once on a deliberate break, then restored with the hash checked:**
  - step 4 with an Allow link added back;
  - the message without `{url}`;
  - Approve not folded;
  - Copy the message removed.
- `tsx scripts/i18n-check.ts`: 17 public and 3 desk languages up to date.
- **Screenshots** in `wt/_shots/onb1237/`: 16 "before" images (the branch's base, 247073a4) and 20 "after" images, at 360 and 1280 px, light and dark. Side-by-side images are in `sbs/`. The scenes:
  - invite step 4 with no roles;
  - step 4 after a refused create;
  - /admin after Approve, with the fold closed, and open (after only);
  - /admin after Create the invite link.

  They come from a local production build on its own Postgres (password auth), with a fake bot token set for the run only. The roles step was answered by `page.route`, so no Discord call was made. The spec used only for the screenshots was not committed. The refusal's install link is checked by those screenshots, not by a committed test: the repo's unit tests render without a DOM, so the button's state after a click cannot be reached there.
- **Design review** (a designer persona and a user persona, separate verdicts): both PASS. Their should-fix was applied: "Show the link" now has the ▾ marker that turns when the fold opens, the same one /admin/changes uses. `Fold.tsx` is inside app/(private) and /admin may not import it.
- `pnpm check`: see the report (exit code given there).

## Open issues

- **/admin's answer box sits under "Invite an alliance",** even after Approve on a request higher in the card. It was like this before.
- **The requester gets no notice of approval** (no account, no Discord id). They must reopen their request page. The copy tells the owner to send the link if the Desk is not opened in a few days.

## Next

- A request link on each alliance's public page, with the alliance already picked (`/w/request?alliance=<id>`), behind a D91 flag, in every public language. Add a per-alliance request limit first.
- A way to tell the requester they were approved, only if requests stall.
- "Set up first, approve last" (D185), if the number of alliances grows.
- Web Share on /admin's answer box, if the owner works from a phone.
- The new-alliance guide (artifact outside the repo) still shows the "Allow LAPTracker to create roles" step; retake that shot after release.

What was missing from the task prompt? Nothing blocking. It did not say that `ROLES_PERMISSIONS` already equals `BOT_PERMISSIONS`, which made the second Discord page pure overhead.

PR: (added by the orchestrator)
