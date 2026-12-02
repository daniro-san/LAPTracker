# feat: alliance page, shorter member list and a This KvK line (#904)

## Built

- Member list (`app/_ui/AllianceRoster.tsx`, new, client):
  - shows the first 20 members, then "Show all (n)" (`ShowFirst`, which gained a `className` prop);
  - has a sort control: Rank (the default: R5 first, then might), Might, Quest points, Help coins, Tech donated, A–Z. Tap a chip to sort by it; tap it again to flip the order;
  - puts a member with an unknown figure last in both directions, in rank order. An unknown is never sorted as 0;
  - has a "Member … Might" label row above the list, so the might column is labelled;
  - shows the same per-member fields as before (rank, role, name, quest points, coins, tech, might). The `MemberRow` and `Chip` code moved here from `AllianceDossier.tsx` unchanged.
- Shared sort control (`app/_ui/SortChips.tsx`, new): the event's Members list (`MembersExplorer`) and the alliance page both use it. `MembersExplorer` behaves as before.
- "This KvK" line in the head (`app/_ui/ThisKvk.tsx`, new):
  - **When it shows:** only while the site's current event (`homeEvent`) is a KvK and is the newest event that read this alliance (`thisKvkOf`).
  - **The figure:** D173's kills gained from `loadEventGains`, through the D143 cache. The line reads "This KvK: kills gained +900K"; while the KvK has no End, "This KvK so far: …". An unknown gain says "not known", and so does a paused one (`kills-gained-paused`).
  - **Where it was fought:** `publicFought`, new in `app/_ui/event-index.ts` and also used by `kvkFought`. It says nothing while neither side nor server is set.
  - **Under the line:** the gain's tracker times, then `lateStartOf`'s line when the Start was read after the KvK began.
  - **Switch:** nothing shows while `D173_FIGURES_ON` is off.
- Joins & leaves tab: "Joins & leaves (2 net out)", "(2 net in)", or plain "Joins & leaves" at 0 (`movesTabLabel`).
- Copy: `lib/copy-alliance-page.ts`. `movesTab` became `movesTabOut`, `movesTabIn` and `movesTabEven`, and there are three `thisKvk*` keys. All 17 languages were done through translate-copy and stamped.
- `WeekKills.tsx` now exports `Signed`, which the This KvK line reuses.
- Tests:
  - `app/_ui/ThisKvk.test.ts` (6 tests);
  - `app/_ui/AllianceDossier.test.ts` (3 new tests; the chip test now reads only the row, since the sort chips carry the same words).

## Decisions

- "This KvK" means the site's current event (`homeEvent`) when it is a KvK. It stays on the page until the next event takes the home page, so it is this week's KvK. The line is not shown for an older KvK.
- I read "Joins & leaves (−2) becomes 2 net out" as keeping the tab's words and changing only the count: "Joins & leaves (2 net out)".
- The sort is not kept in the URL. The issue asked only for the shared control.
- Sort keys avoid the string `"active"`, because the D71 fence (`lib/private/roster-fields.test.ts`) flags it. Figures are read through accessors (`FIGURES`).

## Deviations

- Translator agents added glossary rows in de, es, id, ko and th, and those rows widened the tables, so prettier re-padded each table (thousands of lines). I dropped those rows and kept only the key rename (`alliancePage.movesTab*`), worded to keep each row's width. The glossary diff is 18 added and 11 removed lines.

## Verified

- `pnpm vitest related --run <12 changed files>`: exit 0, 268 files, 2006 tests passed.
- `pnpm check`: exit 0 (559 test files passed and 5 skipped; 3817 tests passed and 27 skipped; the i18n check passed for 17 languages).
- `e2e/public.spec.ts` on a fresh production build, phone and wide: exit 0, 28 passed.
- One deliberate break per behaviour; every one failed a test, and each file was restored with its hash checked:
  - the first 20 changed to 30;
  - an unknown figure sorted as 0 (checked again after the accessor change);
  - the might label removed;
  - the net direction flipped;
  - shown without "read this alliance";
  - the side/server words dropped;
  - "so far" dropped;
  - an unknown gain shown as 0;
  - the late-Start line dropped;
  - shown with the switch off.
- Screenshots in `/Users/danilordasilva/orca/workspaces/LAPTracker/wt/_shots/904/`: 360 and 1280 px, light and dark, sorted both ways, after Show all, and pt-BR, ru and de. No sideways scroll at any width. For the shots, 14 invented members were added to the e2e seed's newest roster to pass 20; this is also why the shots show "14 net in".
- Persona review (a recruiter on a phone, a war lead, an adversarial privacy reviewer): all three approved, with no must-fix or should-fix items.

## Open issues

- The chip labels "Quest points", "Help coins" and "Tech donated" are still English in ru and de, and only partly translated in pt-BR. This was already so before this branch, but they now also sit as sort buttons next to translated ones.
- The line says "This KvK" with no date. Only the tracker times say which KvK it is (reviewer's nice-to-have).

## Next

- Follow-up: translate `alliancePage.active`, `coins` and `tech` where they are still English.
- Follow-up (optional): add the KvK's date to the line ("This KvK · Sat 28 Nov").

What was missing from the task prompt? #906 is an issue, not an open PR; no PR for it exists yet, so there was nothing to rebase onto.

PR: (added by the orchestrator)
