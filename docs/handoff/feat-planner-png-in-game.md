# feat/planner-png-in-game — the planner's PNG for a member on a phone in Discord (2026-12-03/04)

## Built
- **What was wrong.** The owner said the exported PNG was impossible to use in the game:
  - the frame stretched to fit one far spot (X 370, Y 830) and every other alliance's centre;
  - so the 96-spot formation was a thin column with unreadable numbers, on mostly empty paper.
- **The PNG's job now:** a member opens it in Discord on a phone, finds their name or number, and goes to that X, Y in the game.
- **Layout (`app/(private)/_ui/map-plan-sheets.ts`, new, pure):**
  - Spots within 15 tiles of each other on both axes form a group.
  - Far spots: while a group of more than 3 exists, the smaller groups are far spots, listed and never drawn. The rule does not depend on order.
  - Each group is cut along whole columns and rows into parts: at least 36 px a tile, a map of at most 940 × 1100 px, and at most 32 spots a part. It uses the fewest parts possible and, among those cuts, the one with the least empty ground.
  - `byName` sorts names with leading symbols ignored and numbers read as numbers.
- **Drawing, split into one module per job (each under the 400-line cap):**
  - `map-plan-png.ts`: the head, footer, parts, name pictures and export. It returns the number of pictures.
  - `map-plan-png-map.ts` (new): a part's map, engraved as A2. It has a double-ruled frame, a ruled axis band with ticks and the X and Y values, hatched open ground, the castle, the spots, "+" where plots meet, and neighbouring spots drawn as plain ground.
  - `map-plan-png-art.ts` (new): the theme probe, `spotLayout`, the tinted plot, the double-ring number and the building.
    - The building sits beside or under the ring and never overlaps it, even at three digits.
    - In dark mode the building's body takes the plot's colour, so it reads as light lines.
  - `map-plan-png-lists.ts` (new): the number and name lists.
    - Names wrap and are never cut.
    - Columns are balanced by height, with a rule between them.
    - An "Other alphabets" line works in both directions.
  - `map-plan-png-locator.ts` (new): "Where the parts are", shown on part 1.
- **Head:** "Part n of N · Find your name: part 5" (or "parts 6–7"). When the castle's middle is off the part, a bold arrow plus "Castle X 500, Y 500 · about N tiles away", on its own row when it doesn't fit. One lighter line, on map parts only: "X, Y = a spot's middle tile. The game shows the map turned; go by X and Y."
- **Name pictures:** shown when more than 24 spots are kept. Each holds about 2100 px a column, with 10% allowance, shared evenly. When there are several, each head gives its range of names.
- **Files and footer:** files are named `map-plan-<id>-part-k-of-N.png`. The footer always says "Part n of N".
- **Editor (`MapPlanEditor.tsx`):** new words. When an export makes more than 10 pictures, it shows "This plan made N pictures. Discord takes 10 a message…".
- **Other alliances are out of the PNG**, with no centres and no line. Removed with them: the `Others.png` field, the `mapPlan.png.others` key (4 languages, stamps, FR glossary row) and its line in `plans/[id]/page.tsx`.
- **Copy (EN, PT-BR, FR, RU)**, translated by me and stamped with `pnpm i18n:stamp` (only these keys were stale):
  - new keys `mapPlan.png.part`, `.castle`, `.far`, `.byName`, `.index`, `.indexMany`, `.axes`, `.locator`, `.otherAlphabets`, `.many`;
  - `mapPlan.exportHint` rewritten.
- **Tests: `map-plan-png.test.ts`** (new, 7 tests), one per behaviour:
  - an outlier never shrinks the formation;
  - parts are capped;
  - numbers are at least 30 px;
  - a three-digit number never meets the building;
  - only the plan's own spots are drawn (other alliances and far spots are not);
  - lists are in number order and names in alphabetical order, with the pointers;
  - the engraved building (moved here from `map-plan-others.test.ts`, which lost its PNG tests).

## Decisions
- D176 amendment 2026-12-03, written in this PR, records the final design.
- **Orientation:** north-up, X across and Y up, as the approved A2 desk map. We have measured nothing about the game's diamond view beyond the turret names (the north turret is at 509, 509). So there is no compass and no rotation, and the head says to go by X and Y.
- **Several pictures sized for a phone, not one tall image.** Discord's full-screen viewer then shows each one at a readable size after one tap.
- **For the 10-file limit, a warning in the editor, not a cap.** It is the simpler of the two.
- **The head castle icon was dropped.** At head size it read as a smudge (designer and game artist). The bold arrow stays.

## Deviations
- The task offered "other alliances in text only". I dropped them entirely, because the war lead and the designer called the line noise.
- "Other alliances are not drawn as spots" can no longer happen at all: `PngPlan` has no field for them. So its test checks that only the plan's own spots get buildings, and that a far member is named once.

## Verified
- **Deliberate breaks.** Each break failed its test and was restored to its hash:
  - `FAR_MAX = 0`;
  - numbers at `side*0.15` with a 14 px minimum;
  - every spot drawn on every part;
  - no name sort, then a text-only sort;
  - no per-part spot cap;
  - the building ignoring the ring.

  The order-independent far rule has no test. It was not among the four the task asked for, and breaking it passes.
- **Checks through heavy.sh:** `vitest related`, `pnpm check`, and the `desk-map-plans` and `isolation` e2e. The real exit codes are in the orchestrator's report.
  - The e2e needs a local Postgres with `password` auth (D47). I used my own cluster on port 54431, with the e2e ports moved to 3481–3483 and 54432.
- **Renders:** made in Chrome from a temporary preview page with invented data. The page was not committed; a copy is at `orchestrator-tools/design/planner-png/preview-page.tsx`.
- **Images** are in `orchestrator-tools/design/planner-png/`:
  - before: `r1-light-before-96.png`;
  - rounds: r2 was a single-agent draft panel, then r3, r4 and r5 were the full panel;
  - side by side: `rN-sbs-96-light.png`, `-dark.png`, `-discord-full.png` and `-discord-chat.png`;
  - a 150-spot plan whose names take two pictures: `r5-light-after-150-*.png`, with its heads cropped in `r5-heads-150*.png`.
- **Panel** (designer, game designer, game artist, war lead on a phone, member on a phone, adversarial):
  - r3: APPROVE from the designer, the game designer and the member. CHANGES from the war lead, the game artist and the adversarial reviewer.
  - r4: APPROVE from five. CHANGES from the war lead, whose must-fix was the "parts 5–6" pointer.
  - r5: the war lead confirms and the designer takes a last look. Their verdicts are in the orchestrator's report.

## Open issues
- **Several downloads at once:** Chrome may ask the officer once to allow multiple downloads. Not tested on a phone browser.
- **The game's diamond orientation is not measured.**
- **Map tags still cut long names.** "Lantern-…" can appear twice on the map; the list under the map tells them apart.
- **Scattered plans:** a plan of only scattered small groups gives one part per group.

## Next
- On phones, the Web Share API (`navigator.share` with files) could send the pictures straight to Discord.
- Measure the game's diamond view, then consider a compass or a game-view rotation.
- Hatching or a label for the empty corners of L-shaped parts, if officers find them confusing.
- A "Symbols" divider, like "Other alphabets", for names that are only symbols.
- Add the plan's date or the alliance tag to the title, once a plan has such a field.

Docs corrected under "Docs stay true": `docs/decisions/D176-desk-map-plans.md` (dated amendment), `lib/i18n/glossary/fr.md` (removed key).

What was missing from the task prompt? The size limits for a phone (the minimum tile, spots per part and picture height), the threshold for the name list (I used more than 24 kept spots), and Discord's 10-file limit.

PR: (added by the orchestrator)
