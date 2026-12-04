# Chart library trial: visx and Observable Plot against `LineChart` (#1212)

## Built
- A dated amendment to D172 (`docs/decisions/D172-maintained-libraries-before-custom-code.md`, 2026-12-04) with the comparison table, the panel's decision and the conditions for a new trial.
- This file.
- Not committed (as the task asked): the scratch route `app/scratch1212/` (today's chart, a visx copy, a Plot copy, a next/og probe), the two libraries in `package.json` and the lockfile. Copies kept outside the repo in `/Users/danilordasilva/orca/workspaces/LAPTracker/wt/_notes/scratch1212/`.
- Shots and the measured facts: `/Users/danilordasilva/orca/workspaces/LAPTracker/orchestrator-tools/design/charts-1212/` (`side-360-light.png`, `side-360-dark.png`, `side-1280-light.png`, `side-1280-dark.png`, columns Today | visx | Plot | Plot with JavaScript off; single shots in `raw/`; `FACTS.md`).

## Decisions
- Keep `LineChart`; adopt no chart library. Four reviewers (product designer, war lead on a phone, engineering reviewer, adversarial reviewer) each chose keep. Reasons, in the D172 amendment: visx adds 6 lines and 31 packages to replace about 8 lines of maths (D172 point 3 not met); Plot costs 92.9 KB gzip, draws nothing without JavaScript or before its script runs (point 5), and saves no code once D158's band rules are added back.
- No migration issue draft: no library won. The amendment's point 3 names when to try again (a chart type needing about 150 or more new lines of scale, tick or layout code) and in which order (`d3-scale` and `d3-shape` directly, then Plot).

## Deviations
- The task asked for bundle size "inside the real Next build". It was measured as the gzip sum of every script each scratch page loads from `next start` after `next build` (Turbopack), compared with today's chart on an identical page. Next 16.4 no longer prints per-route sizes.
- The library builds are copies of `LineChart` with the drawing swapped, so all three meet the same D158 rules and share the same HTML labels and readout. They are not each library's idiomatic chart (visx `XYChart`, Plot axes and tips). The amendment's point 4 says so.
- Not measured (the adversarial reviewer's list, recorded in the amendment's point 4): `d3-shape` alone, Plot on the server with a DOM shim, Plot with named imports or lazy-loaded, right-to-left text, other languages, PostHog masking. The CSP objection is settled: the scratch pages ran under the app's proxy CSP and Plot drew.
- The issue lists "one product-strategy persona"; the task prompt asked for designer, war lead, engineering and adversarial. I followed the task prompt.

## Verified
- `next build` exit 0 with the scratch routes (through `orchestrator-tools/heavy.sh`); pages served by `next start` with the e2e placeholder environment (`e2e/env.ts` `SERVER_ENV`), no database or upstream call.
- Client JS per page (gzip): today 248.6 KB, visx 248.6 KB, Plot 341.5 KB.
- Server HTML: today and visx carry the SVG and the `role="img"` name; Plot carries neither.
- Keyboard (Playwright, system Chrome, 360 px): Tab to "Earlier", Enter: the readout goes from "Dec 3 · 208M" to "Dec 2 · 207M" on all three.
- Satori probe route: `LineChart` component fails ("Expected <div> to have explicit display: flex"); visx component fails ("Only intrinsic elements are supported inside <svg>"); Plot fails (no `document`; a DOM shim such as linkedom was not tried); a bare path from today's maths and from visx's `line()` both render.
- Packages: visx 31, Plot 42 (counted in a scratch folder with `npm i --ignore-scripts`); no install scripts; `pnpm audit --prod` showed no new finding.
- `pnpm check` (through `orchestrator-tools/heavy.sh`) on c062b3cd (same files as the final commit, which only adds this line): exit 0; 586 test files passed, 5 skipped; 4,035 tests passed, 27 skipped; no migration drift; i18n up to date.

## Open issues
- `LineChart`'s header comment says "the same drawing can go into a next/og picture". The trial shows only its path string can; the component itself fails in Satori. Recorded in the amendment; the code comment is left as is (code change, out of this PR's scope). Follow-up: reword the comment when `LineChart` is next touched.
- D68's original text makes the same claim; D68 is append-only and D172's amendment now records the finding.

## Next
- Nothing to build from this issue. Re-run the trial when a roadmap chart meets the amendment's point 3 condition, starting with `d3-scale` and `d3-shape` under a short decision (D175's rule for other d3 modules).
- Follow-up: reword `LineChart`'s Satori sentence (see Open issues).

What was missing from the task prompt? Whether "inside the real Next build" meant the build's own size report (gone in Next 16.4) or the page's loaded scripts; I measured the scripts each page loads.

PR: (added by the orchestrator)
