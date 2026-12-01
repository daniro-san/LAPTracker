# feat/974-recruit-activity (2026-12-01)

Issue #974: Members → Recruit check shows what a player did in recent events, not only that they were seen.

## Built

- **Recent events section** (`app/(private)/_ui/RecruitEvents.tsx`), between "Newest in our stores" and "Last 30
  days". It replaces the old "Events seen (n)" list.
  - Headline: "Seen in {seen} of the last {n} events we read.", then "Kills gained in {gained} of {known} events
    with known kills." A player seen in none gets "Not seen in an event we read: the last {n}." No known gain gives
    "Kills gained are not known for any event they were seen in."
  - One line under the headline: "Might goes up and down for many reasons, so it does not show activity."
  - One card per event, newest first. The title links to the public event page and uses the date alone while
    the event keeps its generated name, as the public pages do (`isGeneratedName`). Each card shows:
    - "In {tag}";
    - "Kills gained: +12.3K", or "Kills gained: not known, {reason}";
    - "Might change: −1.2M", or "not known";
    - "{tag} members with kills gained: {n} of {m}";
    - "Tracker data: 10:00 to 14:00 ST" (`trackerLine`, shared with the debrief and the member's own page).
  - A 0 card adds: "Their kills did not go up between Start and End. That is not absence: help such as
    reinforcing gains no kills."
  - A card for an event that does not list the player says "Not seen in this event’s readings. We may not read
    their alliance."
  - "Their public player page" links to `/players/{uid}` when a scheduled event lists the player.
- **Figures** (`lib/private/recruit-events.ts`). The last `RECRUIT_EVENTS` = 6 public scheduled events whose End
  was taken (`endedScheduledEvents`, lib/queries/events.ts): manual rounds (D28) and running or unusable Ends are
  left out. For each event, `playerEventReads` (lib/queries/history-gains.ts) reads `playerEventKills` from Start to
  End. That is the same reader and range the public player page uses: `playerEventGains` is now built on it, with
  unchanged behaviour.
  - Kills gained: `member.gain`.
  - Might change: `member.might` (#920).
  - Turnout: the `gainers`/`counted` of the alliance the rule counts the player in, which is their End list's
    alliance, else their Start list's. These are the same fields as the event pages' turnout.
  - Tracker times: the listing rows' times (`listedTimes`, lib/kills.ts).
- **`playerEventKills`** now also returns `alliance` (that alliance's `KillsAlliance`) and `times`. `gainTimes`
  in lib/kills.ts is now `listedTimes` plus a known-gain check, so might change has tracker times even when the
  gain is unknown.
- **The alliance at the time** comes from the event's own Start/End readings that `recruitFacts` already loads
  (`listed`, End over Start). When a kills read exists, the read's alliance takes its place, so a switcher shows
  their End's alliance.
- **Reasons for an unknown gain:**
  - `paused`;
  - `range`: no single Start-to-End figure, for example several windows (D173 point 6);
  - `not_read`: their alliance was not read at Start or End;
  - `lists`: not in both lists;
  - `figures`: two_lists, unknown, fell, not_newer or never.
- **`kills-gained-paused`:** the page passes `killsGainsPaused()`. While it is on, no kills read is made, every
  gain and might change shows "not known, paused", and there is no turnout. The headline says "Kills gained and
  might change are paused while we check the figures."
- **Copy:** 19 new desk keys in `recruitEn`, and the old `recruit.events` key removed. PT-BR, FR and RU come from
  the translate-copy flow: three translator agents, each confined to this worktree; the main checkout stayed
  clean. Then `i18n:stamp`. The translators added glossary rows in `lib/i18n/glossary/pt-BR.md` and `fr.md`.

## Decisions

- **6 events.** The issue suggests 4–6. Six covers about three weeks of scheduled events and keeps the cost bounded.
- **Every scheduled event is listed, not only the player's.** "Seen in 2 of the last 6" then says how much the
  stores hold. A new player or an alliance we don't read shows "not seen" rows, which say "we may not read their
  alliance" and never "absent".
- **Paused hides might change too.** The might change is lib/kills.ts's, from the same result as the gain. While
  paused, the public pages show no figure from that result either. The Total figures in "Last 30 days" stay.
- **Tag at the time:** the kills read's alliance (the one its turnout belongs to), else the event reading's.
- **Query cost per lookup of a stored player:**
  - 1 select for the event list, plus at most 4 per event (`playerEventKills`), so at most 25 for 6 events;
  - while paused, 1;
  - a name search and an unstored ID: none.

  This is one read per event, as the public player page already does for every event. D173's rule decides each
  event on its own, so there is no single query that gives the same figures.
- **No new decision record:** only public fields (kills, might, name, alliance tag, tracker times) are shown.
  Quest points, coins and tech stay out (owner, 2026-11-29).

## Deviations

- The issue asked for a persona design round (officers and a product persona, 360/640/1280) before building. The
  task prompt said to build. I took screenshots at 360 px, light and dark, but ran no persona review.
- No "x of y" for an event whose alliance gain is unknown: the event pages show none then either.

## Verified

- `pnpm vitest related --run` on the changed files: 349 files, 2,691 passed, and 1 failure in my new test. The
  test was wrong: it was missing the second alliance's rows, so the rule correctly answered `not_read`. After the
  fix, lib/private/recruit-events.test.ts passed 8 of 8.
- `pnpm check` (heavy.sh) on the first commit: exit 0. 540 files, 3,710 tests passed; drift clean; i18n has 17
  public and 3 desk languages up to date.
  - Two fix rounds before that: prettier on the pt-BR glossary, and lint complexity on `recentEvent`, which I
    split into helpers.
- Deliberate breaks, each caught, then restored with the hash checked:
  - unknown gain as 0: 4 tests failed;
  - kills read while paused: 1 failed;
  - manual rounds kept: 1 failed;
  - a private field (`avatarUrl`) in a row: 1 failed;
  - a not-seen event counted as seen: 1 failed.
- `pnpm check` again on the final tree (the event title change and this handoff): exit 0, 3,710 tests passed.
- `e2e/isolation.spec.ts`, phone project (heavy.sh, own Postgres cluster on 54620, app on 3677): 37 passed.
- Screenshots at 360 px, light and dark, from a throwaway spec (not committed) against the e2e seed: officer of
  alliance a looking up a member of alliance b.

## Open issues

- **No recruit e2e spec exists.** The e2e guard `otherMembersIn` (e2e/fixtures/test.ts) fails any desk page that
  shows another seeded workspace's member name. The recruit check shows a looked-up player's public name by
  design, and did so before this change. A recruit e2e needs the guard to allow the looked-up player's public
  name on `/w/[slug]/recruit`.
- Wording has not been tested with officers (see Deviations).

## Next

- Optionally, a persona and wording round on the cases in the issue: no kills, only unknown kills, one event, an
  alliance change, several windows, a new player.
- A recruit e2e spec once the guard question above is settled.
- #974 can be closed by this PR, or kept open for the persona round. That is the orchestrator's call: the body
  says `Part of #974`.

## Note, 2026-12-01: persona panel should-fixes

The persona panel approved the page with four should-fixes, all done in this branch:

1. The not-seen headline now reads "Not seen in the last {n} events we read. We may not read their alliance."
2. When a player's Start and End lists name different alliances, the card reads "In {End's tag} (at Start:
   {Start's tag})". `playerEventKills` now also returns `startAlliance`, their Start list's alliance.
3. The `not_read` reason now reads "their alliance was not read at Start, at End or both".
4. An event with no kills result gets the neutral reason `not_ready`, "the figures for this event are not
   ready". `range` is kept only for events configured with several windows (`severalWindows`, now selected by
   `endedScheduledEvents`), where it is the true reason. The component's fallback is also `not_ready`.

Tests: the switcher test also checks `startAlliance`. The several-windows test now stores the event's windows,
expects `range`, and checks that a one-window event with no result gets `not_ready`. Copy is in EN, PT-BR, FR and
RU through the translate-copy flow, and the translators worked only in this worktree. The headline and closing
now use `Closes #974`: the panel round that Deviations and Next mention has been done.

Verified: `pnpm vitest related --run` on the changed code: 204 files, 1,731 tests passed, exit 0. `pnpm check`
(heavy.sh): exit 0, 3,710 tests passed, i18n up to date (17 public and 3 desk languages).

## Note, 2026-12-01: rebased onto origin/dev after #1109

#1109 exported `gainTimes` from lib/kills.ts for lib/queries/week-kills.ts. This branch had turned the same
function into `listedTimes` plus a known-gain check. The resolution keeps both:
- `listedTimes` stays exported, for recruit;
- `gainTimes` is exported again and built on `listedTimes`, with the same answers week-kills expects.

No copy conflict, and `i18n:todo` was empty, so nothing needed stamping.

Checks after the rebase:
- `pnpm vitest related --run lib/kills.ts`: exit 0, 2,156 passed.
- `pnpm check` (heavy.sh): exit 0, 3,717 passed.
- `e2e/isolation.spec.ts` on the phone project (heavy.sh, own cluster): exit 0, 37 passed.

What was missing from the task prompt? Whether the issue's persona design round was still required before the
build, and that no recruit e2e spec exists to run.

PR: (added by the orchestrator)
