# feat-900-who-fought — "who fought" one tap from the ledger

Part of #900. Branch cut from `origin/dev` at `da03faa8`.

## Built

Issue #900 has three points. #939 (PR #1142) already covered part of them:

- **#939's "KvK results" row** already links to War turnout ("who fought"), Biggest changes and Kills by time from the first screen. On the event's alliance page, its "Kills by time" button opens the member list sorted by kills gained. That covers the "alliance heads" part of point 2. I extended what exists and added no second pattern.
- **Point 1, Biggest changes on a KvK.** On a KvK (`kvkOf`), the card opens on Kills ▲ when that tab has a row, and otherwise on the first tab with a row. The rule is `firstTab(scopes, lead)` in `app/_ui/mover-lists.ts`. Both the event page and the alliance page get the tab from `kvkLead` in `app/_ui/kills-range-choice.ts`, one helper next to `kvkOf`. Below 640 px each tab now shows its word on its own line under the mark and arrow. From 640 px the word stays beside them. The `WORD ▲` line under the tabs on a phone was removed, because the open tab now names itself.
- **Point 2, ledger rows.** Under a row's kills gain, after "N of M members gained kills", there is a "Per-member kills →" link (`PerMemberLink` in `app/_ui/KillsContext.tsx`). It opens the alliance's page at `?sort=killsDelta#members`. The tap is counted as `drilldown_opened`, with surface `ledger` and kind `kills`. On a phone card it has its own line; on a wide row it joins the sub-line with " · ". It has a 44 px target over the row's link (`-my-3 min-h-11`), as the roster counts do. It is added by `withPerMember` in `app/_ui/kills-context.ts` only when:
  - the turnout exists, which means D173's gain is known and the gains are not paused (`loadEventGains` returns null while paused);
  - the event has an End. While the event runs, the alliance page may have no change to sort by; War turnout's rows apply the same rule.
- **Point 3, anchors.** #939 had given its targets `scroll-mt-20`, which is 80 px. The sticky header's height is `--site-header`: 64 px plus `env(safe-area-inset-top)`. The site uses `viewport-fit=cover` and is installable (`display: standalone`), so on an installed iPhone the header is taller than 80 px and covered the headings. A new utility, `scroll-mt-header`, is `--site-header` plus 1 rem (`app/globals.css`). It replaces `scroll-mt-20` on every public page, 30 files in all. In a browser tab the result is the same as before (80 px).
- **Copy:** `killsContext.perMember` ("Per-member kills"), in `lib/copy-kills-context.ts`, spread into `lib/copy.ts`, and in all 17 languages. Game terms follow each glossary: Kills stays English except in ko (처치), ru (Убийства) and vi (Tiêu diệt).

## Decisions

- D54 got a dated amendment: tab words on a phone, and Kills first on a KvK. I updated two lines of DESIGN.md to match.
- "War event" means a KvK (`kvkOf`), the same test the results row's title uses.

## Deviations

- I translated the 16 strings myself, following `.claude/agents/translator.md` and each glossary, instead of sending 16 translator agents for one three-word string. I stamped them with `pnpm i18n:stamp`. That command also stamped 30 unrelated desk keys in `lib/private/stamps/{fr,pt-BR,ru}.json`. I reverted those, so they are not in this branch.
- The string is in `lib/copy-kills-context.ts`, next to its group, not in `lib/copy.ts` itself. `lib/copy.ts` spreads that file in.

## Verified

All runs used invented data: my own Postgres 18 on port 54394 with `password` auth, a production build, and Playwright with Chrome. The checks ran through `heavy.sh`.

- `pnpm vitest related --run <38 changed source files>`: exit 0, 266 files, 1,993 tests passed. The first two attempts reported "No affected test files" because zsh passed the whole list as one argument. They proved nothing, and I don't count them.
- `pnpm check` on `e1a3f149`: exit 0. 3,804 tests passed and 27 were skipped. i18n: 17 languages up to date.
- `e2e/public.spec.ts`, phone and wide, on a fresh build of `e1a3f149`: 34 passed, plus 14 shots from a temporary spec that is not committed. Exit 0.
- New tests, one per behaviour. Each failed on a deliberate break and passed again once the file was restored. I checked each restored file's hash.
  - `mover-tabs.test.ts`, the KvK lead: with `firstTab` ignoring `lead`, it fails (1 of 3).
  - `kills-context.test.ts`, the link only with an End and only for a known gain: with the `ended` check dropped, it fails (1 of 7).
  - The three e2e tests (#900) were broken in one build, and all 6 runs (3 tests × 2 widths) failed for their own reason:
    - anchors clear the header: with `scroll-margin-top: 0`, the heading's top was at 0.3 px, under the 64 px header;
    - Kills ▲ opens on a KvK: with `kvkLead` returning undefined, the Kills tab had `aria-selected="false"`;
    - "Per-member kills" opens the members by kills gained: with `ended` set to false in `EventView`, no link was found.
- Database reads: none added. `kvkOf` reads `sharedEvents`, the shared cached read the page already uses (`EventResults` calls it too). The link is built from the D173 result the row already has.
- Persona review: one agent playing a war lead on a phone and an adversarial reviewer, on 360 and 1280 px shots, light and dark, with tab words in ru, sv, vi, de and id. Verdict APPROVE, no must-fix. Its should-fix on the 44 px target is already met: the link has `min-h-11`, as the roster links do. The rest are under Next.
- Shots: `/Users/danilordasilva/orca/workspaces/LAPTracker/wt/_shots/900/`.

## Open issues

- Not tested: Safari or an installed iPhone app, where the safe-area inset is real. Chrome's inset is 0, so the e2e test checks the header's bottom, not the notch case.
- In the e2e seed, the Members list under Kills ▲ is "—". This comes from the data and existed before this change, but on a KvK that tab now opens first.

## Next

- After the link is tapped, the alliance page's range reads "Pre-KvK (from Start)" when the alliance has no reading at 12:00. A war lead reads "Pre-KvK" as "before the war". Its label could say "Whole event" in that case (persona should-fix).
- An empty member Kills list could say why it is empty instead of a bare "—" (persona nice-to-have).
- Ledger row anchors (`#alliance-N`, used by "Jump to my alliance") stop under the ledger's sticky column head from 640 px. That head adds about 30 px below the site header. This existed before this change.
- On a wide row, the link sits on the context sub-line across the row, not under the Kills column (persona should-fix). This is the existing layout of the issue 924 lines.

What was missing from the task prompt? That #939 had already given its section anchors `scroll-mt-20`, so point 3 only fails when the safe-area inset is not 0.

PR: (added by the orchestrator)
