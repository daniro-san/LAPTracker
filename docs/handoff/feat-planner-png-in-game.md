# feat/planner-png-in-game — the planner's PNG for a member on a phone in Discord (2026-12-03)

## Built
- The owner said the exported PNG was impossible to use in the game. The old frame stretched to include one far spot (X 370, Y 830) and every other alliance's centre, so the 96-spot formation was a thin column with unreadable numbers, and most of the image was empty paper.
- The PNG's job is now: a member opens it in Discord on a phone, finds their name or number, and goes to that X, Y in the game.
- `app/(private)/_ui/map-plan-sheets.ts` (new) is the pure layout:
  - Spots within 15 tiles of each other on both axes form a group.
  - The biggest group, and any group of more than 3 spots, is drawn. Smaller groups away from it are "far spots": listed, never drawn.
  - A group is cut along whole columns and rows into as few sheets as fit, as even as the rows allow.
  - A tile is 28 to 48 px, and the frame margin is 1 tile.
  - `byName` gives the alphabetical list.
- `app/(private)/_ui/map-plan-png.ts` draws one 1080 px wide canvas per sheet. Each has:
  - the title and "Part n of N";
  - on the first sheet, "Find your name: part k";
  - when the castle is off the sheet, an arrow plus "Castle X 500, Y 500 · about N tiles away";
  - X rulers above the map and Y rulers on its left;
  - the spots, each number at least 30 px;
  - the sheet's spots by number: number, name, X, Y;
  - on the first sheet, the far spots.
- A plan with more than 24 kept spots ends with "Find your name" pictures: name, number, X, Y, 88 per picture.
- `exportPng` saves `map-plan-<id>.png`, or `map-plan-<id>-1.png`, `-2.png` and so on when the plan takes several pictures.
- `app/(private)/_ui/map-plan-png-art.ts` (new, split out for the 400-line cap) holds the theme probe and the engraved spot and castle drawing, moved unchanged apart from sizes. The minimum name tag is now 18 px.
- Other alliances are out of the picture: no centres and no line. The `png` field of the planner's `Others`, the `others` prop of `ExportPng` and the `mapPlan.png.others` key (4 languages, stamps, FR glossary row) are removed.
- New copy in EN, PT-BR, FR and RU: `mapPlan.png.part`, `.castle`, `.far`, `.byName` and `.index`. `mapPlan.exportHint` is rewritten. The translations are mine, and the stamps were updated with `pnpm i18n:stamp` (only these keys were stale).
- Tests: `map-plan-png.test.ts` (new) has 5 tests: the 4 asked for, plus the engraved-building test moved from `map-plan-others.test.ts`. The other-alliances PNG test was removed with the feature.

## Decisions
- D176 amendment 2026-12-03 records the new layout and the removal of other alliances from the PNG.
- **Orientation:** north-up, with X across and Y up, as the approved A2 desk map.
  - The game's diamond view is not drawn: we have no measured mapping beyond the turret names (the north turret is at 509, 509).
  - No compass is drawn, so it can't mislead. The rulers state the axes. The panel accepted this.
- **Several pictures, not one tall one:** each picture stays about 1080 × 1850–2300, so Discord's full-screen viewer on a phone shows it at a readable size after one tap.
- The panel was one reviewer agent playing all six personas (designer, game designer, game artist, war lead, member, adversarial), in two rounds, to keep within the budget rule.

## Deviations
- The task offered "list other alliances in text only" as an option. I dropped them entirely: both the war lead and the designer called the line noise for the member.
- The "other alliances are not drawn as spots" test now checks that only the plan's own spots get buildings, and that a far member's name appears once (in the list). Other alliances can no longer reach the PNG, because `PngPlan` has no field for them.

## Verified
- Tests: `map-plan-png.test.ts`, 5/5. Each new test was broken once on purpose and failed, and each file was restored to its hash:
  - `FAR_MAX = 0`: 3 tests failed.
  - Numbers sized `side*0.15` with a 14 px minimum: the number-size test failed.
  - Every plan spot drawn on each sheet: the own-spots test failed.
  - The name sort removed: the order test failed.
- Checks: `vitest related`, `pnpm check`, and the e2e `desk-map-plans` and `isolation` specs. Exit codes are in the orchestrator's report.
- Rendered in Chrome from a temporary preview page with invented data. The page was not committed; a copy is `orchestrator-tools/design/planner-png/preview-page.tsx`.
- Images are in `orchestrator-tools/design/planner-png/` (r1 is the draft, r2 was panel round 1, r3 was panel round 2):
  - before: `r1-light-before-96.png`;
  - after: `r3-light-after-96-1..4.png`, `r3-dark-after-96-*.png` and `r3-light-after-small-1.png`;
  - Discord phone simulations (360 × 780 pt at 3x, WebP q0.8): `r3-*-discord-chat.png` and `r3-*-discord-full.png`.
- Panel round 1: CHANGES. Fixed: the other-alliances line, the faded neighbour spots, the name-list pointer, the "about" wording and the name size. Declined, with reasons: date or tag in the title, compass, 3×3 note, hatching, shorter pictures. The castle-arrow "wrong direction" finding was checked and is correct: sheet 1's middle is at Y 503.5, so the castle is almost due east.
- Panel round 2: APPROVE.

## Open issues
- Downloading several PNGs at once: Chrome may ask the officer once to allow multiple downloads. Not tested on a phone browser.
- A plan of only scattered small groups draws its biggest group and lists the rest as far spots.

## Next
- Long names that share their first ~19 characters look the same in the lists. Consider cutting the middle instead of the end.
- Consider a picture with the map only and the list on the next picture, so each map picture is shorter (panel, nice to have).
- Add the plan's date or the alliance tag to the title once a plan has such a field.
- Measure the game's diamond orientation before adding a compass or a game-view rotation.
- On phones, sharing through the Web Share API (`navigator.share` with files) could send the pictures straight to Discord instead of downloading them.

Docs corrected under "Docs stay true": `docs/decisions/D176-desk-map-plans.md` (dated amendment), `lib/i18n/glossary/fr.md` (removed key).

What was missing from the task prompt? Whether the far-spot list and the name list should also exist for small plans; I used a 24-kept-spot threshold for the name list and always list far spots.

PR: (added by the orchestrator)
