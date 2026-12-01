# feat/1031-1035-last-kvks — Last KvKs on the debrief, and the member's own last KvK (issues #1031, #1035)

## Built

- **Last KvKs card (#1031)** at the top of the desk debrief (`/w/[slug]/insights/debrief`), before Thanks. It shows the debrief's KvK and up to 3 KvKs before it, newest first. Origin of the Curse weeks are skipped. Each row shows:
  - the date, with "This KvK" on the debrief's own KvK;
  - the side, in the D174 line's words ("Attack on server 324", "Defence at home"), or "Side not set" when the side is blank;
  - "Kills gained together", from D173's own-alliance row for the Start to the End itself (`eventKills`);
  - "Members with kills gained: n of m", D173's `gainers` of `counted`;
  - "Might change": the sum of End − Start might over the members who have a might at both readings;
  - "Tracker data: 10:00 to 14:00 ST", the times of the Start and End rows.

  It shows alliance figures only, with no member. Code: `lib/private/last-kvks.ts` (`lastKvks`, `trackerLine`), `KvkDebrief.last`.
- **Member's own line (#1035)**: the existing thanks line in "Your progress" is extended, not doubled. It now reads "Thanks for the kills you gained." (only when their own known gain is above 0), then "Your last KvK (Sat, Nov 28): kills gained 90.0K, might change −3.00M.", then the tracker times.
  - Kills come from D173 for the member's own uid (`playerEventKills`, Start to End).
  - Might is their own End − Start.
  - Code: `lib/private/me.ts` (`ownKvk`) and `lib/private/me-parts.ts` (`lastKvkLine`, which replaces `killsThanks`).
- **Pause and unknowns.** While `kills-gained-paused` is on, both features show kills and members as "not known" and keep the might. An unknown figure is never shown as 0. An event with several windows has no kills total (D173 point 6).
- **Repo changes:**
  - `ownEventReads` returns the event id and each row's `source_updated_at`. It no longer reads kills.
  - `scheduledEventMight` returns the rows' tracker times (`EventMight.tracker`).
  - `signed` moved from `kvk-debrief-card.tsx` to `insights-format.ts`, so Me can use it without importing next/og.
  - `mightChange` moved from `kvk-debrief.ts` to `last-kvks.ts`.
- **Copy:** EN, PT-BR, FR and RU through the translate-copy flow (translator per language, `i18n:stamp`). The English "me.kvk.thanks" changed to "Thanks for the kills you gained." The D142 amendment of 2026-12-01 has the new member line in full.

- **The debrief's Thanks, card and "When the kills came" on D173 (coordinator, same branch).** They read the same D173 result as the strip, once per request (`killsReader` in `lib/private/last-kvks.ts`).
  - Lead: D173's own-alliance `gainers` of `counted`, and `gain`.
  - List: members with a known gain above 0, in name order (D75).
  - A member who changed alliance is thanked and marked "(changed alliance)", the public pages' words (PT-BR, FR and RU taken from `killsSwitched`). They stay out of the totals and out of "When the kills came".
  - Unknown or paused shows "No kills gained are known for this KvK.", never 0.
  - "When the kills came" splits each member's D173 gain by the stored readings, as before.
  - `KvkDebrief.counted`, `gainers` and `gained` are now `number | null`.
  - The recap read (`recapKills`) stays only for the mud's members and the roll call's names.
- **"Might" aligned with the glossary** in the PT-BR and FR debrief keys: `debrief.thanks.might`, `debrief.thanks.mightNote` and `debrief.opponent.might` no longer say "poder" or "puissance".

## Decisions

- **Might change in the strip** uses the D69 amendment's rule (members in both readings), as the debrief's opponent row does. It does not use the stored alliance total.
- **Tracker times:** a row's times are D173's own-row `fromAt`/`toAt`. When kills are not known, the strip uses `source_updated_at` of the same Start and End rows instead.
- **Strip window:** `LAST_KVKS = 4`. It reads up to 8 Saturdays, because Origin of the Curse comes every 4th week.
- **Voice:** "Thanks for the kills you gained." ends with a full stop, not an exclamation mark (DESIGN.md voice rule; two translators flagged it).

## Deviations

- The two `me/route.test.ts` tests that asserted the D160 window sum ("700K" over two windows) now assert D173 point 6: kills "not known" for a two-window KvK. This follows D173. It is not a new rule.

## Verified

- `pnpm vitest related --run <changed files>`: all green after the fixes (1 file failed first: the two D160 tests above).
- `pnpm check` through heavy.sh: exit 0. 537 files passed, 5 skipped; 3,689 tests passed, 27 skipped; i18n 17 public and 3 desk languages up to date.
- e2e through heavy.sh, phone project (360 px), production build of commit 63a9e95b, own cluster on port 54611: `board.spec.ts` + `isolation.spec.ts` (which opens the debrief and Me) + a temporary screenshot spec (not committed): 44 passed, exit 0.
  - The first run failed 29 tests with `08P01` because my cluster used `trust` auth. Changing it to `password` fixed that; it was not a code problem.
- Deliberate breaks, each restored and checked by hash. All 7 were caught:

  | Break                                    | Tests that failed                              |
  | ---------------------------------------- | ---------------------------------------------- |
  | Side inferred as "defence" when blank    | `last-kvks` 1                                  |
  | Unknown kills shown as 0                 | `last-kvks` 2                                  |
  | Strip pause ignored                      | `last-kvks` 1                                  |
  | A member uid leaking into a strip row    | `last-kvks` 1                                  |
  | Me reading another uid                   | `me-recovery` 1 (the privacy and figures test) |
  | Thanks shown without a gain              | `me-parts` 2                                   |
  | Me pause ignored                         | `me-recovery` 1                                |

- Screenshots at 360 px, light and dark: the strip, the debrief top and "Your progress". On the e2e seed, the strip's "10 of 10, 900K" matches the Thanks card.

- **Second round (Thanks, card and "When the kills came" on D173, commit 8d91efa8):**
  - `pnpm vitest related --run <changed files>`: 144 files, 1,027 tests passed.
  - `pnpm check` through heavy.sh: exit 0 after one lint-fix round. 538 files passed, 5 skipped; 3,693 tests passed, 27 skipped; i18n up to date.
  - e2e through heavy.sh, phone, fresh production build of 8d91efa8: `board.spec.ts` + `isolation.spec.ts` + the temporary screenshot spec, 44 passed, exit 0. On the seed, Thanks reads "Members with kills gained: 10 of 10. Kills gained together: 900K." and the strip's row for the same KvK reads 900K.
  - New tests:
    - `kvk-debrief.test.ts`: the strip's and Thanks's totals are equal on one KvK, with a member whose kills are unknown; the pause; an unknown total is never 0.
    - `kvk-debrief-thanks.test.ts` (pure, on `killsBetween`): a member who changed alliance is thanked, marked and kept out of the totals, in name order; the top-5 rule.
  - Deliberate breaks, each restored and checked by hash. All 6 were caught:

    | Break                                                       | Test that failed                                                                  |
    | ----------------------------------------------------------- | --------------------------------------------------------------------------------- |
    | Old rule: count unknown members (`counted + never`)         | the equality test                                                                 |
    | Switched mark dropped                                       | the switched test                                                                 |
    | Switcher counted in the total                               | the switched test                                                                 |
    | Pause ignored                                               | the pause test                                                                    |
    | Unknown total as 0                                          | the pause and unknown tests                                                       |
    | Thanks ordered by gain (D75)                                | the switched test (it checks name order)                                          |

    A first try at the old-rule break (`counted + unresolved`) was not caught. A member with no kills at either reading is `never` in D173, not `unresolved`, so I changed the break, not the test.
  - Screenshots: the seed has no member who changed alliance, so "(changed alliance)" is not in them. The pure test covers it, on the page data and on the card.

## Open issues

- None found in this change.


## Next

- Not requested: an e2e assertion for the strip. Only isolation opens the debrief, and no spec checks its content.

Docs corrected (Docs stay true): `lib/queries/kills.ts` header (its reader list was stale: it now names history-gains, kvk, last-kvks and me); D142, D159 and D174 got dated amendments of 2026-12-01.

What was missing from the task prompt? That the debrief's own Thanks card was still on the pre-D173 rule, so the new strip and Thanks could disagree on the same page (the coordinator then added that move to this branch). The prompt also didn't say whether "might change" means the stored alliance total or the members in both readings.

PR: (added by the orchestrator)
