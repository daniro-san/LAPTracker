# fix-event-pages-followups — the event pages' follow-ups from #900

Closes #1161. Built on #900's branch while PR #1162 was open, then rebased onto `origin/dev` once it merged.

## Built

- **Point 1, the range label.** The KvK quick range from the Start to the End read "Pre-KvK (from Start)". A war lead read that as "before the war". It now reads "Whole KvK (from Start)". The key is renamed from `killsRange.preKvk` to `killsRange.wholeKvk` (`lib/copy.ts`, `app/_ui/kills-range-choice.ts`). It is translated in all 17 languages, and each language's glossary row is updated.
- **Point 2, the empty Kills list.** Biggest changes' member Kills list (D173) showed a bare "—" when it was empty. It now says why, in place of the dash:
  - "Members' kills gained are not known for these readings.": there is no result (paused, or no comparable reading), or no member has a known gain with a place;
  - "No member gained kills between these readings.": members have places, but no gain is above 0;
  - "Too many members share the top places to show here.": `topOf` drops the list when ties make it longer than 10.

  `memberKills` in `lib/queries/movers.ts` works out the reason (`KillsEmptyWhy`) from the same result it already had. `withMemberKills` carries it as `killsWhy`, `memberScope` passes it on, and `Movers.tsx` shows `copy.ledger.killsEmpty[why]`. This covers the event page and the event's alliance page. Lists other than the member Kills list still read "—". The new strings are `ledger.killsEmpty.{unknown,none,tied}`, in all 17 languages.
- **Point 3, the jump under the sticky headings.** From 640 px, the ledger's column names stick under the site header (`StatTable`). A row reached by its anchor (`#alliance-N`, "Jump to my alliance") now has `sm:scroll-mt-[calc(var(--site-header)+3.5rem)]`. With one line of column names that is 28 px clear of them. Below 640 px the column names are hidden, and `scroll-mt-header` still applies.
- **Point 4, Safari.** Checked in Playwright's WebKit only. See Verified.

## Decisions

- The label is "Whole KvK (from Start)", not "Whole event". "KvK (12:00 → End)" sits next to it, and "Whole event" is the label for any other event. "Whole KvK" keeps the two KvK ranges side by side and says that the range covers the whole KvK day.
- The margin of 3.5 rem covers column names that wrap to two lines in a longer language (about 45 px below the header).

## Deviations

- I translated the 3 + 1 strings myself, following `.claude/agents/translator.md` and each glossary, as #900 did. I did not start 16 translator agents for short strings. They are stamped with `pnpm i18n:stamp`. No desk stamps changed.
- Prettier realigned the glossary tables of id, nl and tr, because their old row set a column's width. That churn is whitespace only: `git diff -w` shows one changed row per glossary.

## Verified

All runs used invented data: my own Postgres 18 cluster on port 54396, the e2e seed, and production builds. Heavy checks ran through `heavy.sh`.

- `pnpm vitest related --run <9 changed source files>`: exit 0, 280 files, 2,111 tests passed, 23 skipped.
- After the rebase onto `origin/dev` at `5ca4fb96` (#1162; its tree is the same as #900's branch tip, `42717c16`):
  - `pnpm check`: exit 0. 3,820 tests passed and 27 were skipped. i18n: 17 languages up to date.
  - `e2e/public.spec.ts`, phone and wide, on a fresh build: exit 0, 36 passed.
- New tests, one per behaviour. Each failed on a deliberate break and passed again once the file was restored. I checked each restored file's hash.
  - `app/_ui/mover-tabs.test.ts`, the empty list's reason. With `emptyWhy` always returning "unknown", it fails: expected "none", got "unknown".
  - `e2e/public.spec.ts`, "Jump to my alliance lands the row clear of the header and the ledger's column names (#1161)". Without the `sm:` margin, the wide run fails with the row's top at −12.4 px from the column names' bottom. With the fix it is +27.6 px at 1280 px and +15.6 px at 360 px.
  - `app/_ui/kills-range-choice.test.ts`: its three expected labels now read "Whole KvK (from Start)".
- Database reads: none added. The reason comes from the D173 result the page already loads.
- **WebKit (point 4).** A temporary spec, not committed, kept as `/Users/danilordasilva/orca/workspaces/LAPTracker/wt/_shots/events-fu/zz-tmp-1161.spec.ts.txt`, ran in Playwright's WebKit with the iPhone 15 profile at 360 px and at 1280 px. It checked the results row's two section jumps, "Jump to my alliance" and the Members heading after "Per-member kills". Each target's top was measured against the header's bottom, and also against the ledger's column names for a row:
  - inset 0: 16 px clear everywhere, and 28 px for the ledger row at 1280 px;
  - an emulated 47 px top inset (the header padded by 47 px and `--site-header` raised by 47 px, as `env(safe-area-inset-top)` would do): the same gaps.

  Playwright's WebKit cannot set a real `env(safe-area-inset-top)`, so this emulates the notch. It was not tested on a real iPhone, in Safari on macOS, or as an installed app.
- Persona review: one agent playing a war lead on a phone and an adversarial reviewer, on 360 and 1280 px shots, light and dark, Chromium and WebKit. Verdict APPROVE, no must-fix. I applied its should-fix: the tied reason first said "to list them", which read as a contradiction next to Kills by time, which lists the same tied members. It now says "to show here". The rest is under Next.
- Shots: `/Users/danilordasilva/orca/workspaces/LAPTracker/wt/_shots/events-fu/`.

Docs corrected (Docs stay true): `docs/DESIGN.md`, in `movers` (an empty member Kills list says why) and in `my-alliance` (the jump clears the column names).

## Open issues

- A real iPhone, notch included, and the installed app are still unchecked (point 4). Only WebKit with an emulated inset was run.
- In the e2e seed, the member Kills list is empty for the "tied" reason. The other two reasons are covered by the unit test only.

## Next

- The selected quick range uses the same dark fill as the primary "Show" button, so it does not read clearly as the selected one (persona nice-to-have).
- "No reading at 12:00, when the KvK opened: total only" on the alliance page could read "only the whole-event total is known" (persona nice-to-have, second-language readers).
- The ledger's Kills column shows a bare "—" under a total with no change, the same kind of dash point 2 fixed (persona, outside this issue).
- With the emulated notch, a thin line from the card above shows just under the header's lace after a jump (cosmetic, persona nice-to-have).

What was missing from the task prompt? Which empty case the seed shows (members tied at place 1), and that Playwright's WebKit has no notch inset, so point 4 can only be emulated here.

PR: (added by the orchestrator)
