# feat/919-week-kills-sources (2026-12-01)

Issue #919: where a KvK week's kills came from, on the public player and alliance pages. Built on D173 (switch on,
#929) and the might change of #1106.

## Built

- **Query:** `lib/queries/week-kills.ts` (`weekKills`). It finds the newest public scheduled event whose server day
  is a KvK day (`isKvkDay`) and whose End has finished. Then it reads, in one read-only repeatable-read transaction
  (`inOneState`), two selects:
  - the usable daily rosters of the previous Saturday, the Friday and the KvK Saturday (fresh, no error, members,
    a tracker time);
  - the event's Start and End rows (finished, fresh, no error, alliance on the event's list).

  The rows are only the alliance's own, or for a player only the rows that list them, with that uid only.
- **Four parts**, each lib/kills.ts's `killsBetween` between two stored readings, which are the only two readings
  of their own window:
  - rest of week: the previous Saturday's daily read to Friday's;
  - reset night: Friday's daily read to the KvK's Start;
  - KvK: Start to End;
  - after KvK: End to the KvK Saturday's daily read.

  An alliance's part is its gain (`KillsAlliance.gain`) with its tracker times. A player's part is their own
  `KillsMember.gain` and `might` (#1106), with the times from `gainTimes`, now exported from lib/kills.ts.
- **Unknown, never 0:** a part without a usable reading at an edge, or with a value D173 can't use, is `gain: null`.
  `total` (the four parts added) exists only when every part is known. Otherwise the card says "Not added up: one
  part is not known".
- **Card:** `WeekKillsCard` (app/_ui/WeekKills.tsx). It sits after the growth card on `/players/[uid]` and on
  `/alliances/[unionId]`. It has the lead with the KvK's date and the note that kills include kills made while
  defending. Each part shows its label, its span in words, "Tracker data: … to …" and the signed gain, or "Not
  known: no usable value at one of its edges". A player's part also shows "Might −200". Numbers go through
  `Num`. There is no percent. When no part is known, there is no card.
- **Loader:** `loadWeekKills` (app/_ui/week-kills.ts) reads through the D143 cache (`sharedRead("week-kills", …)`;
  a daily read and a run invalidate it). While `D173_FIGURES_ON` is off or `kills-gained-paused` is on, it reads
  nothing and the card is hidden.
- **Copy:** lib/copy-week-kills.ts (`weekKills`, 13 strings). It is translated into the 17 public languages and
  stamped. Translators added glossary rows in es, fr, ja, ko, nl, th, tr, uk, vi and zh-CN. Prettier realigned
  those glossary tables.

## Decisions

- **Four parts, not three.** The task prompt names three (reset night, KvK, rest of week). The issue's Build list
  and "Done when" name four, with "after the KvK" (End to Saturday's daily read) separate. One "rest of week" part
  can't cover both Sunday to Friday and End to Saturday, because each part is one gain between two readings. So
  the card has four.
- **Each part is its own two-reading window.** D173 point 6 forbids figures across an event's windows. The daily
  reads aren't readings of any event window. Each part passes its two readings as the only readings of one window,
  keyed `start` and `end` so `compareKeys` orders them. With two readings, a member's own listings at both are
  their whole history, so `history` is empty. `killsBetween` falls back to those listings (deliberate break B3
  showed a separate history builder changed nothing).
- **Only a one-window End.** The End row must be window 1. A KvK with several windows would have its KvK and after
  parts unknown. KvKs have one window today.
- **The week total adds the four parts.** It is shown only when all four are known, as "The four parts add up
  to …". It isn't a separate Saturday-to-Saturday gain: each part counts the members in it at both of its own
  readings, so a switcher can count in one part and not another.
- **Paused hides the card.** The other loaders show gains as unknown while paused. A card made only of "Not
  known" lines says nothing, so it's left out, as the card is when no part is known.
- **Daily reads are used whatever their time.** A daily roster stored by "Get today's details" (D133) can be from
  earlier in the day. Each part shows its tracker times, so the reader sees the real edges.

## Deviations

- The #865 raid reads (Sat/Sun 00:00 ST) aren't used. They are opponent reads on the private desk
  (`raid_reads`). D173's 2026-12-01 amendment records that production has none with member lists. Public pages
  can't read desk data.

## Verified

- `pnpm vitest related --run` on the changed files: 2,564 passed and 1 failed (my own card test, a spacing
  assertion). After fixing it, the two new test files pass 7 of 7.
- New tests, on invented data:
  - lib/queries/week-kills.test.ts (5): the four parts with tracker times and the total; a missing Friday read
    gives two unknown parts and no total; a player's own gains and might; an unusable kills value (null) leaves
    the KvK and after parts unknown; no week while the End is still running.
  - app/_ui/week-kills.test.ts (2): the card says "Not known" and "Not added up" and adds nothing; the loader reads
    nothing while paused.
- Deliberate breaks, each restored with its hash checked:
  - B1, an unknown part added as 0: caught (2 tests).
  - B2, the reset night from Thursday's read: caught (3).
  - B4, pause ignored: caught (1).
  - B5, an unknown part drawn as a number: caught (1).
  - B6, a null kills value read as 0: caught (1).
  - B3, history ignored: not caught. This showed the history builder was redundant, and it was removed.
- `e2e/public.spec.ts` plus a temporary screenshot spec (not committed), 360 and 1280 px, on an own Postgres
  cluster: 28 of 28 passed, exit 0. The card showed on the seeded alliance and player pages at both widths with no
  sideways scroll.
- In the e2e seed, "Reset night" and "After KvK" read "Not known". The seed's event kills (Start 1,000,000) are lower
  than Friday's daily read (1,030,000), so D173 counts it as a fall and leaves the part unknown. That is the
  intended answer. It's also why the not-known line was changed from "no usable reading" to "no usable value": a
  reading existed there. The 17 languages were updated. pt-BR, nl, tr, zh-CN and ru first kept the old meaning and
  were sent back once.

## Open issues

- A player who switched alliances inside a part gets their personal gain (`switched`) with no mark on this card.
  The player page is their own, so it's shown plainly.

## Next

- Follow-up: Event vs event, or the event's alliance page, could link to this card for the KvK's own week.
- Follow-up: re-check the parts once a KvK with several windows exists, if one ever does.

What was missing from the task prompt? The prompt named three parts and the issue four. The prompt also didn't say
what a part's edges are when a daily read comes from "Get today's details" rather than the 23:30 read.

PR: (added by the orchestrator)
