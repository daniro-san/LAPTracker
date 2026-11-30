# fix — invites finish on phones when Discord's answer opens in another browser (issue 1063)

## Built

- **The invite's sign-in survives the browser switch.** On a phone, the invite link opened in Discord opens in Discord's own browser. "Sign in with Discord" hands off to the Discord app, and Discord's answer opens in the phone's browser, which has none of the first browser's cookies.
  - `lib/private/invite-sign-in.ts`: the state is now `invite.<invite id>.<32 random bytes>`, and no state cookie is set. The random part's sha256 is stored on the invite for 10 minutes.
  - The callback (`stateInvite`) does four things: finds the invite by id, compares the hash with `secretEquals`, checks the expiry, and clears the hash in the write that accepts it, so each state works once.
  - A state that fails is counted under `w:ip:<address>` and refused with `bad_state`. The 429 at the IP limit still comes first.
  - In a browser without the link's cookie, the callback also sets `__Host-lap_invite` to `c.<id>.<claim>`, so the steps after go on in that browser.
- `lib/private/invite.ts`: `inviteFrom` accepts the `c.` credential. It is checked against `claim_hash` with `secretEquals`.
- `lib/repo/alliance-invites.ts`: `setSignInState` and `takeSignInState`. `lib/schema-invites.ts` and `drizzle/0104_invite_sign_in_state.sql` add two nullable columns: `alliance_invites.sign_in_hash` and `sign_in_expires_at`.
- `lib/private/sign-in.ts`: one state rule for the workspace and chooser callbacks.
  - `stateRefusal` moved here from invite-sign-in. `overLimit` and `badState` are the parts the invite shares.
  - The workspace's `finishSignIn` now uses the shared rule instead of its own copy.
  - A state with **no** state cookie goes to `/w/<slug>?e=browser` (the chooser: `/w?e=browser`) and is not counted. A state that differs from a cookie that is present is still refused with `bad_state` and counted.
- New copy `signin.e.browser`, shown by the `/w/[slug]` sign-in page and the `/w` chooser: "Your sign-in came back in a different browser, so it did not finish. Tap Sign in with Discord to start again here." It is in EN, PT-BR, FR and RU, translated by the translate-copy flow and stamped.
- `lib/analytics/server.ts`: the failure code `browser` is added to `SIGN_IN_FAILURES`.
- Tests:
  - `lib/private/invite.test.ts`, three tests:
    - Started in one browser and finished in another with no cookies, through to the workspace being made.
    - A state used twice, a state past 10 minutes, and a forged state are each refused and counted (3).
    - The link opened again in a new browser still signs in, and the first browser's unused state stops working.
  - `lib/private/sign-in.test.ts`, one test: no state cookie goes to `?e=browser` with nothing counted. The existing test for a wrong state, refused and counted, still passes.
- e2e: `e2e/invite.spec.ts`, two tests.
  - The invite is started in context A. Discord's answer is opened in a fresh context B with no cookies. B is signed in and picks the server, and a replay of the same answer is refused with 400.
  - A workspace sign-in that comes back in a fresh context lands on the sign-in page with the line.
  - For this, the e2e stub (`e2e/stub-server.mjs`) answers Discord's authorize page, token exchange, `/users/@me` and `/users/@me/guilds`.
  - `e2e/env.ts` sets `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` (placeholders) and points `DISCORD_API_BASE_URL` at the stub. The bot token stays empty.
  - The seed adds two known alliances with no workspace (`INVITEES`), one per project.
- Docs: a dated amendment in D73, the trade-off and choice, and a pointer amendment in D130.

## Decisions

- **Stored hash, not HMAC.** The orchestrator asked for an HMAC over invite id, expiry and nonce, with the nonce recorded for single use. An HMAC needs a new server secret, and single use still needs a stored record. A random nonce whose hash is stored on the invite has the same properties without the secret: it cannot be forged, it lasts 10 minutes, it works once, and it names one invite. The full reasoning is in D73's amendment of 2026-11-30.
- **CSRF trade-off.** Without the cookie, the invite callback no longer proves that the browser that finishes is the one that started. For an invite this adds no power. Starting needs the invite link, and whoever holds the link can claim the invite directly. The page shows the account's name and that account's servers only.
- **Normal sign-in keeps the cookie** (task point 2: the friendly page). Anyone can start a workspace sign-in, so dropping the cookie there would open login CSRF.
- **(a), the in-app browser notice, was dropped**, as the orchestrator allowed once (c) works. The invite now finishes in whichever browser Discord's answer opens.
- **One new browser-side cookie value only.** The `c.` credential reuses the claim secret. Opening `/api/w/invite/<token>` always builds `i.`, and the request's Continue builds `r.`, so `c.` can only come from the callback.

## Deviations

- The e2e stops at the server pick, not at "the workspace is created". Making the workspace needs `DISCORD_BOT_TOKEN`, and setting it in `e2e/env.ts` would turn on the bot features in every desk spec. The unit test runs the whole flow across two cookie jars, through to the workspace made (`finishes in a browser with none of the first one's cookies, and the workspace is made there`).
- The task's test "in-app browser detection" was not written, because (a) was dropped.

## Verified

- Reproduction before the fix: the new e2e spec against unchanged code, phone project. Both tests failed. In the second browser, the invite callback and the workspace callback each showed the bare JSON `{"code":"bad_state"}`.
- After the fix:
  - `pnpm vitest related --run` on the changed files: 525 files passed (5 skipped), 3,585 tests.
  - `pnpm check` on the final commit: exit 0.
  - The whole e2e suite on a fresh build, because `e2e/env.ts` changed for every spec: exit 0, 152 passed, 11 skipped (the specs' own one-project skips). That includes invite 4/4, isolation 37/37 and desk-flows 8/8. No outbound host was logged.
- Six deliberate breaks, each caught by its test, and each file restored to its original hash:
  - single use removed;
  - a missing cookie counted;
  - a wrong state not counted, on the workspace and on the invite;
  - no `c.` cookie set for the other browser;
  - a reopened link unable to start a new sign-in.
- Screenshots at 360 px, in the session scratchpad `shots-1063/`:
  - `before-invite-bad-state-360.png`, `before-workspace-bad-state-360.png`;
  - `after-invite-other-browser-360.png`;
  - `after-workspace-other-browser-360-light.png`, `after-workspace-other-browser-360-dark.png`.
- No upstream API, Discord or PostHog call. Invented names only.

## Open issues

- A Discord answer that takes more than 10 minutes, or one for a sign-in replaced by a newer one, is refused with the bare `bad_state` JSON and counted. That is the old behaviour for an expired state; a friendlier page for it is a possible follow-up.
- Invites that are mid-sign-in at deploy time (old state without an id) fail once with `bad_state`. Starting again works.

## Next

- Release with the migration `0104_invite_sign_in_state` (two nullable columns, no backfill).
- After release, send the GRD officer the invite link again. Opening it inside Discord now works.

What was missing from the task prompt? That the e2e server had Discord sign-in unconfigured (no client id, Discord API at 127.0.0.1:9), so an e2e of the invite flow first needed the stub and env changes.

PR: (added by the orchestrator)
