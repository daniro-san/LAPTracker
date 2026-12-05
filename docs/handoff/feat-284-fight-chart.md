# feat/284-fight-chart — KvK debrief: our kills by 15 minutes, and who gained kills in each slot

Part of #284.

## Built
- **Desk, KvK debrief, "When the kills came" card:** a new "By 15 minutes" part under the two bars.
  - A sentence names the busiest 30 minutes, with their kills and their share of the kills gained together.
  - A line under it gives the kills that no slot holds, and says that the columns and those kills add up to the bars above.
  - One column per 15-minute slot from the Start to the End. It uses the fight clock's strip (`PulseStrip`), with the KvK's hours (12:00–16:00 ST) shaded. A hollow box means no update from the game. A line means no reading.
  - A readout with 44 px ‹ › steps. It starts on the busier slot of the busiest 30 minutes.
  - The chosen slot opens "Who gained kills, hh:mm–hh:mm ST (n)" in a native `<details>`. It lists names only, in name order, with no figure beside a name. It never lists who did not gain kills.
- `lib/private/kvk-debrief-slots.ts`:
  - `kvkSlots` refines `kvkWhen` and does no second calculation. A member is placed only when `kvkWhen` splits them (`partsOf`).
  - Within each part (before the KvK, the KvK, after it), a member is placed only when every reading of that part has their kills and those kills never fall. Otherwise the part goes to `rest`.
  - A step across a missing reading (longer than one slot) also goes to `rest`, and its slots show "no reading".
  - So the slots of each part plus `rest` equal the When bars exactly.
  - Slot state follows `serverPulse`: a member's might change alone counts as an update.
  - `kvkSlotsWords` builds the `EventClock` with `eventClock` and the busiest span with `busiestOf`: the same functions the fight clock uses.
- `kvk-debrief-when.ts`: `whenFrame`, `frameKills`, `partsOf` and `killsAt` are exported so the slots reuse them. `kvkWhen`'s behaviour is unchanged, and its tests pass.
- `PulseStrip`:
  - It takes `words` (`StripWords`; public callers pass `stripWords(copy)`) in place of `copy`.
  - It has an optional `band` that shades columns.
- `Readout.tsx`: a new `ReadoutChosen` shows its children only while its column is chosen.
- `kvkDebriefView` takes `everyMin` (`SAMPLE_EVERY_MIN`). The page passes it. The card route does not, so it gets no slots.
- Desk words are in en, pt-BR, fr and ru.

## Decisions
- **Which chart:** the persona panel voted A+C 4–1. The war lead, the officer on a phone, the product strategist and the designer voted A+C. The adversarial reviewer voted C, with conditions that the build meets: names only, name order, no "who did not", no clear time shown as a separate figure, and no reading never shown as 0.
- **Why not offense vs pressure:** it needs a new per-slot might calculation for every alliance, against "data trust first". The adversarial reviewer also noted that a might drop is not only pressure.
- **Where the figures come from:** the slots are the When card's own kills, so they match Thanks and When on the same page. They can differ from the public fight clock's alliance split, which counts the whole alliance from its readings (`serverPulse` step). Both are disclosed where they are shown.
- No new decision number.

## Deviations
- **The who list:** D158 rule 7 (c) says up to 12 names inline, and 13 to 60 in the sheet or the pane. This build uses the debrief's existing `<details>` pattern for every count, as Fighting in the mud does. Recorded in D158's amendment of 2026-12-05. Moving both to `SetSheet` is a follow-up.
- **Design review "side by side":** there is no approved prototype for this surface. The reviewer compared the app against the public fight clock strip, the reference look.

## Verified
- **Tests:** `lib/private/kvk-debrief-slots.test.ts` (6), `app/(private)/_ui/DebriefSlots.test.ts` (1), and `app/_ui/PulseStrip.test.ts` (+1 for the band).
- **Deliberate breaks:** each of the 8 new tests failed under its own break, and each file was restored with its hash checked. The breaks were placement, the clean-run rule, missing reading, might-only update, the who rule, the readout start, the who list filter and the band.
- **Local run:** a dev server on the e2e seed with invented names. The seed's last KvK got 15-minute samples whose per-member kills and might changes are copied from real public readings of KvK 354 (`/players/<uid>?through=354`, 32 public pages, no upstream quota). The real 12:15 reading is missing there too.
  - Before 12:00: 29.0K. 12:00 to the End: 967K.
  - The slots before 12:00 add up to 29.0K.
  - The KvK slots add up to 677K. With the 289K in the 12:00–12:30 gap, they make 967K.
  - The data was never committed.
- **Shots** at 360, 640 and 1280, light and dark, closed and open, in `wt/_shots/fight284/`, plus `ref-fightclock-360-*.png`. No horizontal overflow at any width. The steps measure 44×44, and the summary is 44 px tall.
- **Designer and storytelling review:** PASS, no must-fix. Should-fix 1 and 2 were applied: the no-clear-time line now sits beside the busiest sentence, and the key sits under the strip. Storytelling: "the bars show a mostly KvK fight, the dark columns show 13:15–13:45, and the '8 members' readout shows who."
- `pnpm vitest related --run <changed source files>` (heavy.sh): exit 0, 196 files, 1490 tests. One earlier run failed on a banned French form ("pas de relevé"); it was fixed.
- `pnpm check` (heavy.sh): exit 1. Prettier, ESLint and tsc passed. vitest: 4080 passed and 4 failed, all 4 in `lib/late-run-limit.test.ts` ("a retry or a forced run in an event with several windows"). The same 4 fail on a clean `origin/dev` tree (`git archive`), so they are not caused by this change; they look clock-dependent. Run alone: `check-drift` passed, and `i18n-check` passed after the stamps.
- The desk translations (pt-BR, fr, ru) were written by hand in this branch, not by translator subagents, then stamped with `pnpm i18n:stamp`.

## Open issues
- `lib/late-run-limit.test.ts`: 4 tests fail on `origin/dev` as of 2026-12-05 (pre-existing, not touched here).
- The designer's should-fix items not done, because they touch shared components that public pages use too:
  - Give the chosen column a stronger mark than the underline (`PulseStrip`).
  - Make the ‹ › steps look like buttons (`Readout`).
  - Use lighter, denser names in debrief who lists (`Name`).
  - Raise the contrast of the dark-mode band.
- `vitest related` returns "No affected test files" when the list also holds test files. Pass source files only.

## Next (follow-ups for #284)
- **Offense vs pressure (desk):** needs a shared per-slot might figure for every alliance, built once in `serverPulse`, first. Owner input: is net might drop an acceptable stand-in for "pressure"?
- **"My war card" (player page):** a player's kills per slot (a chart over `PlayerThroughEvent`'s readings) and the alliance's busiest slots in the viewer's time.
- **Discord End line, "busiest hh:mm–hh:mm, n % of the day's kills":** from `busiestOf`, public channel. Owner input: it adds a post line, and D159's catalog decides posts.
- **V5 "my alliance" on the public alliance page:** kills per slot from `serverPulse` parts.
- **The fight clock's window picker:** see the 2026-11-16 comments.
- **Pattern note:** "busiest 30 minutes were the same in both events", only after 2 or more sampled KvKs (issue rule).
- **Analytics** (product persona): count a slot's who list opening (`ws_drilldown_opened`, kind `kvk_slot`) to see whether officers use the who list.

What was missing from the task prompt? The prompt did not say whether the who list should show per-member kills. I left them out, per the adversarial and designer reviews and D75.

## Review round 2026-12-05
- D158 got a dated amendment recording the `<details>` choice for the debrief's who-lists; the component is unchanged.
- Added one test for the null returns of `kvkSlots` (no frame, a missing frame, `everyMin` of 0 or less). Under a deliberate break (the guard removed) it failed; the file was restored with its hash checked.

PR: (added by the orchestrator)
