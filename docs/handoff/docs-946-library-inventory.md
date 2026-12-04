# Spike: custom code that a maintained library or the platform could replace (#946)

Owner's request (2026-11-28, D172): check the app for custom code that a maintained library, a platform API or a package we already have could replace, to make the code simpler and easier for agents to maintain. This file is the inventory, following the repo's spike convention (`docs/handoff/08zz*-spike-*.md`, `docs-950-spike-home-away.md`). No product code, no dependency added, no upstream or production call.

The task prompt scoped this session to the inventory and a ranked top 3. The issue also asks for a small working comparison on one real use, outside the repo, for each top candidate, and an adversarial review of every "replace". Those are steps 1 and 2 of each follow-up issue draft below; they were not run here.

## Built
- This file only.
- Library sizes were measured in a scratch folder outside the repo (npm, `--ignore-scripts`, esbuild 0.25.0 `--bundle --minify --format=esm`, React external, then gzip). Nothing was installed in the repo.

## Method and certainty
- **Lines:** `wc -l` of the module and of its colocated `*.test.ts`, on `origin/dev` at c0a20db4. Comments are included; this repo's modules carry long header comments, so the code alone is roughly 60–80 % of the count. Certainty: exact count, rough measure of effort.
- **Churn and past bugs:** `git log --oneline -- <file>`; "fixes" are commits whose subject starts with `fix`. PRs are squash-merged, so one commit is one PR. Certainty: lower bound; a bug fixed inside a `feat` PR is not counted.
- **Library facts:** `npm view <pkg>` on 2026-12-04: latest version, its release date, licence, install scripts (`preinstall`/`install`/`postinstall`), runtime dependency count. Not checked here: GitHub issue handling, advisories beyond the ones D175 already checked, React 19.3 / Next 16.4 compatibility in practice. Those are D172 point 2 checks for the follow-ups.
- **Size:** gzip of a minified ESM bundle of the imports the replacement would use. Certainty: within about 20 %; tree-shaking in the Next build may differ.
- **Savings:** an estimate of the custom lines a library would remove, read from the code. App rules (privacy, figures, game facts, D158 chart rules) always stay ours, so savings are much smaller than the module size.

## Inventory

Recommendation words follow the issue: **keep**, **make smaller**, **replace**, **test first**. "Watch" means keep now and look again when a named condition changes.

### Charts and visuals

| Area | Our code (code / tests, PRs, fixes) | What it does, why custom | Candidates (licence, release, gzip, install scripts) | Risk | Recommendation |
|---|---|---|---|---|---|
| `LineChart` (`app/_ui/charts/LineChart.tsx`) | 341 / 134, 7 PRs, 4 fixes | Line over time with D158 rules: one cadence on the line, event readings as hollow dots inside the event band, MIN_SPAN so a flat line draws flat, peak/low labels in HTML. Satori (next/og) refuses SVG `<text>`, so all labels are HTML and the same drawing can go into a picture. Used by 3 consumers (growth card, member pages). | Observable Plot 0.6.19 (ISC, 2026-11-05, 3 deps, **96.6 KB gzip**, none); visx `@visx/shape`+`@visx/scale` 4.0.0 (MIT, 2026-06-11, 18.2 KB gzip, none); uPlot 1.6.32 (MIT, 2025-03-14, canvas, 23.1 KB gzip, none); Recharts 3.11.3 (MIT, 2026-11-29, 10 deps, 109.6 KB gzip, none) | A library draws the path and scales only; event bands, cadence rule, MIN_SPAN and label placement stay ours. Plot, Recharts and uPlot render in the browser (Plot needs a `document`), so the server-rendered chart and the Satori picture would become a second way (allowed by D172 point 5, but two ways). visx is React SVG primitives: server-safe, smallest, but saves only the scale and path maths (~40 lines). | **Test first** for the next new chart type (top 3, item 1). Keep `LineChart` as is: its custom part is mostly D158 rules no library has. |
| `Bar`, HTML bars (`app/_ui/charts/Bar.tsx`, pulse bars) | 67 / 52, 1 PR, 0 fixes | One bar as an HTML box with the D158 null/zero/min rule. Server-safe, no hooks. | Any chart library | A library is heavier than a `div` with a width. | **Keep.** |
| `Readout`, `DrillPath`, `DrillReveal` | 212+66+16 / 55 | Tap-to-read a column, the chart drill path in the URL (D158 rule 7). | Library tooltips | Libraries' tooltips are hover-first, which DESIGN.md rules out; the URL state is D68's. | **Keep.** |
| KvK map gestures, square scene (`KvkMapScene.tsx`) | 382 / 444 (whole scene) | Old drag, pinch and slop code (~90 lines). | d3-zoom, already in use on the true-scale map (D175) | — | **Replace, already decided** (D175): removed with the square scene within one release of `kvk-map-a2` going on for good. Nothing new to file. |
| Map planner drag (`MapPlanDrag.tsx`, #1113, #1118) | 218 / 0, 2 PRs, 0 fixes | Pointer Events drag with slop, a piece's footprint following the tile, edge pan, second finger cancels, mouse vs finger rules, d3-zoom hand-off. | d3-drag 3.0.1 (ISC, 2026-11-03, already in the lockfile as a dependency of d3-zoom; **+0.9 KB gzip** on top of d3-zoom); @dnd-kit/core 6.3.1 (MIT, 2024-12-05, list-oriented) | d3-drag would take pointer capture, click suppression and multi-touch bookkeeping (~40–60 lines); slop, footprint, edge pan and the d3-zoom hand-off stay. D175 requires a new decision for any other d3 module. @dnd-kit targets sortable lists, not a map. | **Watch.** Re-check if the drag code gets a second fix or a second draggable surface appears; then d3-drag under a short D175 amendment is the cheapest option. |
| Map plan PNG (`map-plan-png.ts`) | 388 / 0 | Canvas 2D and `toBlob` (D176 compared libraries already). | — | — | **Keep** (platform). |

### UI parts

| Area | Our code | What it does, why custom | Candidates | Risk | Recommendation |
|---|---|---|---|---|---|
| `Sheet` and its Back handling (`lib/brand/components/Sheet.tsx`, `sheet-close.ts`) | 270+115 / 186, 11+2 PRs, **6+1 fixes** | Already the platform `<dialog>` with `showModal()` (focus trap, `aria-modal`, Escape). Custom: one history entry per open modal so Back closes the sheet, the dirty-form "Discard?" step, iPhone keyboard and sticky-bar scrolling. The #948 reviews found Back/Forward bugs after a refresh with two sheets open, and an error screen at WebKit's 100-history-changes limit. | Platform: `closedby` attribute and the CloseWatcher API (Android back closes a modal `<dialog>` in Chromium without a history entry). @radix-ui/react-dialog 1.3.1 (MIT, 2026-10-12, 15 deps); react-aria-components 1.23.0 (Apache-2.0, 2026-12-02, 8 deps); vaul 1.1.2 (MIT, 2024-12-14, last release two years ago) | The bugs are in the history entry. Radix, React Aria and vaul manage focus, dismissal and animation, which `<dialog>` already gives us; as far as their docs show, none of them manages a history entry for Back. So a library would likely replace the part that works and keep the part that breaks. The platform route could remove the history entry on Android Chromium but not for desktop Back or iOS Safari. | **Test first** (top 3, item 3): test the platform first, libraries only to confirm they don't solve Back. |
| Menus (`MoreMenu.tsx`), disclosures | 39 | Native `<details>`. | Radix Dropdown | — | **Keep** (platform). |
| Members list filters and URL state (`members-list-state.ts`) | 184 / 0, 4 PRs, 1 fix | Query and order in the address with `replaceState`, order remembered in localStorage. | nuqs 2.10.3 (MIT, 2026-11-10) | Most URL state in the app is read on the server (D68, D171), which nuqs doesn't change; it would help only the few client-side lists. | **Watch.** Reconsider if a third client-side list keeps its state in the address. |
| Long lists and tables | `StatTable`, "Show more" | 100–200 rows at most. | TanStack Table / Virtual | No need at this size. | **Keep.** |

### Dates, numbers, words

| Area | Our code | What it does, why custom | Candidates | Risk | Recommendation |
|---|---|---|---|---|---|
| Date and time words (`lib/date-words.ts`, `app/_ui/format.ts` `makeClock`) | 86 / 36; 219 / 105 (19 PRs, 7 fixes) | Already `Intl.DateTimeFormat` and `formatRange`; custom only for the app's word forms (PT/FR month dots, "ST", date-format cookie). | date-fns, Luxon 3.7.2 (MIT, 4.4 MB unpacked) | Would add a layer over `Intl`. | **Keep** (platform). Note: two date-format modules, public (`makeClock`) and desk (`dateWords`); see Open issues. |
| Time-zone conversion | `lib/schedule.ts` `wallClock`+`zonedToUtc` (~35 lines); `lib/calendar-time.ts` `partsIn`+`zoneOffset` (~35 lines); `lib/private/time-zones.ts` `offsetMinutes` (~15 lines). schedule.ts: 21 PRs, 6 fixes | **Three** hand-written offset routines over `Intl.DateTimeFormat#formatToParts`, one with a two-pass DST settle. `wallClock` builds a new `Intl.DateTimeFormat` on each call. Used on the server and in client components (calendar, members). | Platform `Temporal` (present in Node 26.13: `typeof Temporal === "object"`; browser support, especially Safari, not verified here); temporal-polyfill 1.0.9 (MIT, 2026-11-29, 19.4 KB gzip); @date-fns/tz 1.5.0 (MIT, 2026-05-21, 0 deps, **1.7 KB gzip**) | Scheduling and the event windows hang on `zonedToUtc`; a wrong offset moves a read. The rewrite must keep every `schedule.test.ts` case and add DST-edge cases. | **Make smaller** (top 3, item 2): one zone module on `Intl` now, so the internals can move to `Temporal` later in one place. |
| Zone list (`zone-table.ts`, `time-zones.ts` search) | 253 + 355 / 54 | zone.tab countries, city and offset search, "ST +3" parsing. `Intl.supportedValuesOf("timeZone")` has no countries. | — | — | **Keep** (app rules; generated data). |
| Compact numbers (`lib/compact.ts`) | 32 / 22 | K/M/B/T in every language (D78). `Intl` `notation: "compact"` uses each locale's suffixes (`bn`, `bi`, `万`), which D78 rules out. | — | — | **Keep.** |
| Plurals and placeholders (`lib/words.ts`) | 32 / 32 | `Intl.PluralRules`, `{x}` fill (#704 banned raw use elsewhere). | i18next / ICU MessageFormat | — | **Keep** (platform). |
| Relative time, lists | several `*-words.ts` | Already `Intl.RelativeTimeFormat` / `ListFormat`. | — | — | **Keep.** |
| Translations (`lib/copy.ts`, `lib/i18n/*`, stamps, `scripts/i18n-check.ts` 169) | 17 languages | TS dictionaries, stamps for stale keys, the translate-copy skill. | next-intl 4.16.3 (MIT, 2026-12-03), Lingui | A move touches every page and 17 dictionaries for no user-visible gain; stamps and the check are ours either way. | **Keep.** |

### Files, images, export

| Area | Our code | What it does, why custom | Candidates | Risk | Recommendation |
|---|---|---|---|---|---|
| OCR image preparation (`lib/screenshot/prepare.ts`) | 288 / 113, 3 PRs, 0 fixes | PNG decode/encode on `node:zlib` (~110 lines of codec: chunks, unfilter, Paeth, inflate, encode) plus the OCR rules (row-background grey, resize to 716 px, status bar). D74 measured it against sharp. Not an 8-bit non-interlaced PNG: passed to Tesseract unchanged. | fast-png 8.0.0 (MIT, 2025-12-18, 2 deps, 11.1 KB gzip, server only); pngjs 7.0.0 (MIT, last release 2023-02-20); sharp 0.35.6 (Apache-2.0, native libvips binaries) | fast-png would drop the codec part and also decode 16-bit, palette and interlaced PNGs (today passed through unprepared). OCR results must be re-measured. sharp means native binaries per platform: ruled out by D74. | **Keep.** Stable, no fixes. Revisit with fast-png only if unprepared PNG types show up in real uploads. |
| Picture header size (`picture-size.ts`) | 83 / 0 | Width/height from JPEG/WebP/PNG headers before decoding (a memory guard), browser-safe. | image-size 2.3.0 (MIT, 2026-11-30, 0 deps) | Security guard; 83 lines that don't change. | **Keep.** |
| Browser resize (`notice-picture-prep.ts`, `screenshot-upload.ts`) | 144 | `createImageBitmap` with `resizeWidth`, canvas `toBlob`. | — | — | **Keep** (platform). |
| ZIP writer (`lib/zip.ts`) | 98 + 27 test helper | "Download our data" (D125): deflate on `node:zlib`, UTF-8 names, no ZIP64. | fflate 0.8.3 (MIT, 2026-07-20); client-zip 2.6.0 (MIT) | 98 lines, 1 PR, no fixes, server only. | **Keep.** |
| CSV write and read (`workspace-export.ts` `csv`, `sheet-parse.ts` `parseDelimited`) | ~25 lines of CSV inside 272 and 176 | BOM, CRLF, per-language separator; RFC 4180 parse of pasted cells. | papaparse 5.7.1 (MIT, 2026-11-11) | The CSV part is small; the rest is app rules (columns, units, zones). | **Keep.** |
| Server images (next/og, `/img/*`) | — | Already the platform (Satori via next/og). | — | — | **Keep.** |

### Security, Discord, push, jobs

| Area | Our code | What it does, why custom | Candidates | Risk of changing / of keeping | Recommendation |
|---|---|---|---|---|---|
| Sessions (`lib/private/session.ts`, `lib/admin-session.ts`, `lib/auth.ts`) | 131 + 51 + 71 | Random token in a `__Host-` cookie, only its sha256 stored; HMAC admin cookie; `timingSafeEqual` (CLAUDE.md hard rule). All `node:crypto`. | iron-session, jose, Auth.js | Changing: new session format, migration of live sessions, new review of the D71/D105/D131 rules. Keeping: small, standard primitives, no custom crypto maths. | **Keep.** |
| Web Push (`lib/web-push.ts`, D148) | 167 / 104 | VAPID JWT and aes128gcm encryption on `node:crypto`, checked against RFC 8291's own test vector; push hosts allow-listed. | web-push 4.0.0 (MPL-2.0, 2026-11-06) | Changing: adds a dependency tree to a security path for no new feature. Keeping: crypto code we own, but proven by the RFC vector. | **Keep.** |
| Discord interactions (`discord-interaction.ts`) | 379 / 292 | Ed25519 check with `node:crypto`, zod schemas for payloads, command routing, D101 translate. | discord-interactions 4.4.0 (MIT, 2025-10-09) for `verifyKey`; discord-api-types 0.38.62 (MIT, 2026-11-30, types and constants only) | `verifyKey` would replace ~12 lines. discord-api-types would replace a few constants (`PING`, `PONG`, `EPHEMERAL`, permission bits) at zero runtime cost, but zod still validates the boundary, so the types would sit beside the schemas. | **Keep.** Watch discord-api-types if more Discord features add constants. |
| Rate limits (`lib/repo/auth-attempts.ts`) | 67 | Postgres table, because serverless instances share no memory. | @upstash/ratelimit 2.2.4 (MIT) | Needs Redis: a new external service (owner decision under D172 point 4). | **Keep.** |
| Upstream retries, quota (`lib/sources/v1.ts`, `budget.ts`) | — | Retries are counted against the upstream quota and logged per call. | p-retry | A generic retry would hide the quota rules. | **Keep.** |
| Scheduled jobs (`lib/tick*.ts`, `schedule.ts`) | — | GitHub cron tick (D01), game cycle and windows. | — | App rules. | **Keep** (zone maths: see time zones). |
| Migrations (`scripts/migrate.ts`) | 64 | One HTTP transaction per migration; drizzle's own migrators failed (PR #19, recorded in the file). | drizzle-kit migrate | Recorded failure. | **Keep.** |
| Validation | zod in 99 modules | Boundary validation. Only 3 of 107 route files read a body without zod (shots and share routes, which take files). | — | — | **Keep.** Already the library. |

### Tests and harness

| Area | Our code | What it does | Candidates | Recommendation |
|---|---|---|---|---|
| Changed tests (`scripts/test-changed.sh`) | 14 | `vitest --changed` plus every test that reads files from disk. | Vitest alone | **Keep** (the second half is why it exists). |
| Migration drift (`scripts/check-drift.ts`) | 50 | Wraps `drizzle-kit generate/check`, restores `drizzle/`, handles its TTY quirk. | `drizzle-kit check` alone | **Keep.** |
| DB tests, browser tests, property tests | — | PGlite (D19), Playwright (D150), fast-check. | — | **Keep** (already libraries). |
| Hooks (`scripts/hooks/*`) | — | Env guard, PR base guard, Stop check. | — | **Keep** (repo rules). |

## Top 3 worthwhile replacements (ranked)

Ranking weighs maintenance saved and bugs avoided against risk, with the roadmap (owner, 2026-11-29: Origin of Chaos, then trusted numbers and charts, then the map). Each draft is ready to paste as an issue; none was created.

### 1. Chart library trial on one real chart (test first)

Why first: charts are next on the roadmap, the owner asked for this comparison (issue comment, 2026-11-28), and today every new chart type is drawn by hand. The trial decides how the next charts are built; it does not touch `LineChart`.

> **Title:** spike(charts): try visx and Observable Plot on one real chart, against today's `LineChart`
>
> **Why:** D172 point 5 allows a chart library when it meets D172's checks; the owner wants charts that look like LAPTracker without being drawn by hand each time (#946, 2026-11-28). Inventory: `docs/handoff/docs-946-library-inventory.md`.
>
> **Do (outside the repo, invented data):**
> 1. Rebuild the player growth chart (`GrowthCard` + `LineChart`) with **visx** (`@visx/shape`, `@visx/scale` 4.0.0, 18.2 KB gzip, server-safe React SVG) and **Observable Plot** 0.6.19 (96.6 KB gzip, browser). Optional third: uPlot 1.6.32 (canvas, 23.1 KB) only if both fail.
> 2. Use `lib/brand/tokens.css` colours, our fonts and line styles; light and dark; 360 and 1280 px. Keep D158: one cadence on the line, event readings as hollow dots in the band, MIN_SPAN, labels as HTML text, numbers beside the chart.
> 3. Screenshot each next to today's chart. Record what needed documented options vs overrides, what breaks on a library update, and whether one shared theme covers all.
> 4. Check the Satori picture: can the same code draw into next/og, or is it a second way?
> 5. One product-strategy persona and one adversarial reviewer (does the library add weight or a second way without removing code?).
>
> **Result:** a recommendation per library and, if one wins, a D-decision draft with D172 point 2 results. No app change in this issue.
>
> **Done when:** screenshots, the comparison table and the persona verdicts are in the handoff.

### 2. One time-zone module (make smaller, Temporal-ready)

Why second: three hand-written offset routines do the same job in `lib/schedule.ts` (`wallClock`/`zonedToUtc`), `lib/calendar-time.ts` (`partsIn`/`zoneOffset`) and `lib/private/time-zones.ts` (`offsetMinutes`). `schedule.ts` has had 6 fix PRs, and a wrong offset moves a read or an event window (data trust). CLAUDE.md "Reuse, one source" asks for one implementation. No dependency is needed now; it puts the code in one place so `Temporal` can replace its inside later.

> **Title:** refactor(time): one zone-conversion module for schedule, calendar and time zones
>
> **Why:** three copies of "wall clock in a zone" and "offset at an instant" (`lib/schedule.ts`, `lib/calendar-time.ts`, `lib/private/time-zones.ts`); `wallClock` also builds a new `Intl.DateTimeFormat` on every call. Inventory: `docs/handoff/docs-946-library-inventory.md`.
>
> **Do:**
> 1. One module (e.g. `lib/zone.ts`, client-safe, no project imports) with `wallClock(at, zone)`, `offsetMinutes(zone, at)` and `zonedInstant(day, hhmm, zone)`, cached formatters. The three callers use it; their own copies go.
> 2. Keep every case in `schedule.test.ts`, `calendar-time` and `time-zones` tests; add DST-edge cases (a skipped hour, a repeated hour, a 30- and 45-minute zone).
> 3. Check `Temporal` support: Node 26 has it; record Safari and the other browsers from an official source. If every supported browser has it, use it inside the module; else note the condition and keep `Intl` (temporal-polyfill 1.0.9 is 19.4 KB gzip; @date-fns/tz 1.5.0 is 1.7 KB gzip, if a library is wanted at all, under D172).
>
> **Not in scope:** the date word forms (`dateWords`, `makeClock`), zone search.
>
> **Done when:** one implementation, all old and new tests green, `pnpm check` green.

### 3. Sheet Back handling: platform first (test first)

Why third: `Sheet.tsx` has the highest fix rate in the inventory (6 fix PRs of 11), and the #948 reviews found more Back/Forward bugs. But the fix is unlikely to be a library: the sheet is already a native `<dialog>`, and the bugs are in the history entry, which Radix, React Aria and vaul don't manage (by their docs). The trial should prove or disprove that, and try the platform's own close handling.

> **Title:** spike(sheet): can the platform replace the sheet's history entry for Back?
>
> **Why:** `lib/brand/components/Sheet.tsx` and `sheet-close.ts` push one history entry per open sheet so Back closes it. #948's reviews: after a refresh with two sheets open, Back then Forward closes both; at WebKit's 100 history changes in 10 s, closing a sheet showed an error screen. Inventory: `docs/handoff/docs-946-library-inventory.md`.
>
> **Do (outside the repo first):**
> 1. On a bare `<dialog>`: test the `closedby` attribute and CloseWatcher (Android Chrome back gesture without a history entry), desktop Back, and iOS Safari, with nested sheets, a refresh, focus return, right-to-left text and the production CSP.
> 2. Confirm from docs and one quick test that @radix-ui/react-dialog 1.3.1 and react-aria-components 1.23.0 add nothing for Back beyond what `<dialog>` gives.
> 3. Propose the smallest design: e.g. history entry only where the platform can't close on Back, or one entry for the whole stack instead of one per sheet.
>
> **Result:** the measured behaviour table per browser and a design to fix the #948 cases. No new dependency expected.
>
> **Done when:** the table and the proposal are in the handoff, with the #948 cases listed as pass or fail.

## Decisions
- The inventory lives in this handoff file, as the repo's other spikes do, instead of a separate `docs/inventory-946.md`.
- "Weigh maintenance, not novelty": 29 of the 35 rows are **keep**, mostly because they already use the platform (`Intl`, `<dialog>`, `<details>`, `createImageBitmap`, Canvas, `node:crypto`, `node:zlib`) or a library we have (zod, d3-zoom, next/og, Playwright, PGlite), or because the custom part is an app rule a library wouldn't hold.
- The only **replace** is the one D175 already decided (square map gestures). Nothing new is recommended for direct replacement without a trial.

## Deviations
- The issue asks for a working comparison of each top candidate and an adversarial review of each "replace". The task prompt asked for an inventory and issue drafts only, so both are steps of the drafts above instead.
- Chart library trials with screenshots and personas (owner comment of 2026-11-28) are draft 1, not done here.

## Verified
- Line counts, PR counts and fix counts from `wc -l` and `git log` on c0a20db4.
- Registry facts from `npm view` on 2026-12-04; gzip sizes measured as described in Method.
- `Temporal` present in Node 26.13.0 (`typeof Temporal` is `"object"`); browser support not checked.
- `pnpm check` (through `orchestrator-tools/heavy.sh`) on 3fd501bf: exit 0; 578 test files passed, 5 skipped; 3,944 tests passed, 27 skipped; no migration drift; i18n up to date.

## Open issues
- Two date-format modules: public pages use `makeClock` (`app/_ui/format.ts`), the desk and board use `dateWords` (`lib/date-words.ts`). They serve different settings (the public date-format cookie), so this may be correct; not checked in depth. Follow-up candidate under "Reuse, one source".
- `lib/schedule.ts` `wallClock` creates an `Intl.DateTimeFormat` per call (perf note; folded into draft 2).
- Not checked: GitHub issue handling and advisories for each candidate (D172 point 2 "Maintenance"); bundle sizes inside the real Next build.

## Next
- Owner or orchestrator: pick which drafts to file. Suggested order: 1 (charts, roadmap), 2 (time zones, data trust), 3 (sheet Back).
- Look again at the "watch" items when their condition happens: d3-drag (a second drag fix or a second drag surface), nuqs (a third client-side list with address state), discord-api-types (more Discord constants), fast-png (unprepared PNG types in real uploads).

What was missing from the task prompt? Whether the issue's own "small working comparison" and adversarial review were expected in this session; I read the prompt's "inventory, not a rewrite" as no, and moved them into the drafts.

PR: (added by the orchestrator)
