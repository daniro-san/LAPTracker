# feat/516-member-card: the photo in the card header, and thanks and roll call marks in History (#516)

Closes #516: every point of the issue is now done, either earlier or in this PR.

## Built

- **Photo in the header** (`app/(private)/_ui/MemberCards.tsx`, `MemberSheet.tsx`). The photo (`/img/avatar/[uid]`) is on the left of the header. Beside it, in one column:
  - the rank;
  - the status, with its since, added-by and note lines;
  - the Raid Shield block during the raid;
  - the stat strip.

  Before this, the photo and rank had their own row above the header. `HeadTop` draws the same row while the card loads, so nothing jumps. At 360 px the tabs now start 28 px higher.
- **History** (`lib/private/card-history.ts`, `MemberCardTabs.tsx`). The order is: "Thanks shared", follow-up notes, "Roll calls, last 8 weeks", "Earlier values". Both new parts cover 8 game weeks: from the Monday 7 weeks before this game week's Monday, up to today.
  - **Thanks shared.** One line per week whose posted thanks share named the member, for example "Week of Mon, Nov 23 · Discord, members’ board". It leaves out failed shares and board shares an officer took down. The read is `sharesNaming` in `lib/repo/thanks.ts`.
  - **Roll calls.** The newest mark per roll call, in Roll call's own words. It shows only while the Roll call tab is on. It keeps archived roll calls (D120). It leaves out:
    - deleted roll calls;
    - cleared marks;
    - Raid prep.

    The lines are inside `ph-no-capture`, so session replay does not record them. The read is the existing `ownMarks` (`lib/repo/me.ts`), now with a `{ from, to?, archived? }` range. The member's own page passes `{ from: today }`, so its behaviour is unchanged.
- A code comment in `lib/private/member-squads.ts` says that a short squad's empty slots are a guess.
- To keep `memberCard` within the 80-line lint limit, the trend-base lines in `lib/private/member-card.ts` moved into a helper, `trendBases`.
- New words, `card.history.*` (6 keys), in EN, PT-BR, FR and RU.

## Decisions

- **Thanks are matched by the member's current name.** `thanks_shares` keeps names, not uids (D114). So a renamed member's older shares are missed, and a later member with the same name would get an earlier member's weeks. Both limits are written in D136 and in the repo comment.
- **Raid prep is left out of History.** D136's amendment of 2026-11-22 says the card shows nothing about shields outside the raid window.
- **"Thanks" means the shares officers posted.** The weekly "Top this week" lists are computed on demand and are not stored per week, so they cannot be part of History.
- **Archived roll calls stay in History.** D120 says their marks still count.

## Deviations

- The status of the other points of the issue, checked on origin/dev:
  - Already done: the Follow-up action and the message to send (#633); the shield line (#681); the review tests (#630); `lib/repo/player-reads.ts`.
  - The `daily_rosters` index: it already exists (`daily_rosters_member_uids_idx`, GIN), so nothing was needed.

## Verified

- `pnpm vitest related --run <changed files>` (through heavy.sh): exit 0, 176 files, 1,284 tests passed.
- `pnpm check` and the e2e runs: see the report. Their exit codes are given there.
- Deliberate breaks. Each one failed its test, then the file was restored with `git checkout` and its hash checked:

| Break | Test that failed |
| --- | --- |
| takedown filter removed | card-history "names each week…" |
| place order swapped | card-history "names each week…" |
| `archived: true` dropped | card-history "lists their roll call marks…" |
| Raid prep kept | card-history "lists their roll call marks…" |
| no upper day bound | card-history "lists their roll call marks…" |
| Roll call switch ignored | card-history "says nothing of roll calls…" |
| photo left out of the header | MemberCards "puts the photo beside…" |
| thanks after the notes | MemberCards "shows the thanks first…" |
| roll calls not masked | MemberCards "shows the thanks first…" |

- Lean panel: one review agent acting as a designer, an ESL officer on a phone and an adversarial engineer. It used 360 px shots, before and after, in EN light and dark and in PT-BR, FR and RU. The shots are in `wt/_shots/516/`.
  - First round: designer APPROVE, officer APPROVE, engineer CHANGES (D136 out of date; taken-down shares shown; the same-name limit not documented).
  - All three were fixed. Second round: APPROVE from all three.
- Shots measured: no sideways scroll, and no button or link under 44 px in any after shot.

## Open issues

- When two roll calls fall on the same day, History lists them in id order, oldest first.
- On Elixir Scramble, "Did not join" reads harsher in an 8-week list than "Not this time" does. This is the existing roll call wording (officer persona).

## Next

- Designer: "Week of Mon, Nov 23" repeats "Mon". A date without the weekday would read cleaner.
- Designer: a long Needs help note wraps to 3 lines in the narrow column beside the photo. Consider moving it under the row when it is long.
- Consider storing uids on `thanks_shares`, so that History survives renames.

Docs corrected: D136 (amendment of 2026-12-04, covering "Not built here" and "Deferred: the avatar in the header").

What was missing from the task prompt? Whether "thanks" meant the posted shares or the computed weekly lists, and whether Raid prep marks belong in History. I chose the posted shares and left Raid prep out, for the reasons in Decisions.

PR: (added by the orchestrator)
