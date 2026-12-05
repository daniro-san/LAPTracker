---
version: 1
name: Old Grandmas — Event Ledger
description: The design contract for every UI session of LAPTracker. A guild ledger kept by someone's grandmother in a plague year — paper, ink, a wax seal, a half-finished scarf on the chair. A serious tool with a wink; the numbers are the point, the craft lives in the margins.
tokens: lib/brand/tokens.css
---

**Tokens live in code, once.** Every value — the colours in light and dark, the type scale, spacing, radii, layout widths, the shadow — is a token in `lib/brand/tokens.css`. Tailwind reads it through its `@theme` blocks (`bg-paper`, `text-display-md`, `max-w-(--page-max)`), and code that cannot read CSS (icons, the Open Graph image, the manifest, /brand's colour table) reads it through `lib/brand/palette.ts`. This file names each token's role and the rules for using it, and never repeats a value: `lib/brand/tokens.test.ts` fails on a colour value here. A new or changed token goes in `tokens.css`, with its role here in the same commit. `/brand` shows every token and component as built.

## Who uses this, and in what language

Members of a game alliance on server 325 — Russia, Spain, Brazil, the United States and more — on phones, in a Discord thread, often during or right after the event. Most are not native English readers; some read no English at all. Translation is a later phase (after Phase 8); **being usable without it is a requirement now.** The test is literal: a member who speaks no English opens the page and, within ten seconds, finds their alliance, sees whether might and kills went up or down and by how much, and knows when the numbers are from.

### Language-light rules

- **Numbers first, words second.** Every data row reads as `label · number · signed delta with arrow · percent`. The label is one word, the same word the game's own UI uses (Might, Kills, Members), because the players already know those words in the game. In a language whose game word is sourced (ko, vi, ru: `lib/i18n/glossary/<tag>.md`) the label is that word; elsewhere it stays the game's English word (D52).
- **Three channels for every state**, never one: colour **and** an arrow/sign **and** a short word. Green alone, an arrow alone or English alone is not enough. Colour-blind safe by construction.
- **One legend, once.** A compact legend (arrow up/down, same, rank, the stale mark, the rounded mark, and the `*` of a change that includes members who left, only where a change carries it) sits under the header; nothing else explains itself in a sentence.
- **A mark only when something is wrong** (Session 7d, 07c S2). Rows carry `○ Stale` or `✗ Failed` when their data is; good data carries no mark, so history rows do not repeat a word that means nothing weeks later.
- **The game's four words stay in blank mode** (D23, 07c N1, D52): Might, Kills, Members and Level are the labels members read in the game's own UI, so the ten-second test keeps them, in the page's language where the game's word is sourced; every other string is blanked.
- **Sentences only in the margins.** The grandma voice lives in empty states, error pages, section titles and the admin area. Status is chips, not prose: `Last updated at Oct 31, 14:01 server` and `Next update at …` (owner, 2026-11-05: these replace the earlier `Before ✓ 12:01` · `After ✓ 16:01` chips). A public page has no paragraph.
- **`/brand` is exempt from the paragraph rule** (07c N7, #54): it is the brand guidelines for whoever builds the site, `noindex` and linked from nowhere, so its rules and "when to use" lines are sentences. Its strings still live in `lib/copy-brand.ts`, and its React keys never come from copy.
- **Dates and numbers through `Intl`** with the request's `Accept-Language`: `16:01` not `4:01 PM`, `3,94B` for pt-BR, `3.94B` for en (compact numbers use K, M, B, T in every language and keep the locale's decimal separator, D78). Every public time is server time and says so (`16:01 server time`) unless the viewer chose their own zone in the settings gear; then it reads `16:01 your time`, and a table corner reads `Your time` (D38). No UTC twin (owner, 2026-11-05). Dates follow the locale unless the viewer chose an order (`31 Oct`, `Oct 31`, `31/10`, `31.10`, `2026-10-31`); the month name stays in the locale's language. /admin and Discord always use server time; /admin writes it in the glossary's date words with ST (`Sun, Nov 22, 09:20 ST`, issue 915). Relative times (`4 days ago`) are secondary.
- **Universal symbols where they are truly universal**: ▲ ▼ for change, an outlined dot for stale, a magnifier for search, ✓ ✗ for done/failed. No icons that need a culture to read (no thumbs, no wink, no skull for kills — "Kills" is already the game's word). One exception (owner, 2026-11-06, D54): the Movers tabs, four to a 360 px row, lead with a drawn mark — boxing glove for Might, skull for Kills, trophy for Rank — with the word on its own line under the mark below 640 px and beside it from 640 px (D54 amendment 2026-12-02, issue 900).
- **Every string in `lib/copy.ts`**, none in components, so translation later is a file, not a refactor. Keys are stable identifiers; the value is the English text.
- **The ledger is for the whole server, not for OGs.** Other alliances in the top 10 will use it, so nothing is pinned: order is strictly by rank, and rank numbers (`#1 … #20`) are shown because they are language-free. A viewer may pick _their_ alliance once (tap the tag → "This is my alliance"); it is highlighted and gets a "jump to" control, remembered in `localStorage` for that browser only — a per-viewer convenience, never server state, and the page is correct without it.

## Navigation and hierarchy

- Skip link (UX review N7): "Skip to the ledger" is the first Tab stop of every public page (`SiteHeader`; the admin pages have none). It is screen-reader only until focused, then shows at the header's top left in the soft drawn frame on paper, 44 px tall with 16 px of padding on each side (issue 473), and jumps to `main` (`id="main"`).
- Focus on drawn controls (issue 473): a control in the soft drawn frame (chips, filter links, Details) draws its keyboard ring 2 px wide in plum, 5 px outside the box, past the frame; on the header bar the ring is wax paper, 3 px out. A filled primary button's ring is plum too (its own text colour is paper). A scrolling row of chips leaves room for the ring.
- Ledger rows from 640 px (issue 473): every row has the same tracks, the lead at least 10rem and each figure column at least `--fig-min` (0 below 768 px, 6.75rem from 768 px). A change and its percent are two unbroken pieces; when they do not fit side by side, the percent goes under the change, never into the next column.
- Names in rows and cards (issue 473, `.name-fit` in app/globals.css): an alliance or player name wraps between words only; a single word too long for its line ends in "…" instead of breaking mid-word. Page titles (`h1`) still break, so the full name is always on the page.
- Footer (UX review N9): the byline, then one short line ("Fan-made. Not affiliated with 37Games, Eyu or Last Asylum Plague.") and a 44 px "More" `<details>` that opens the full disclaimer in the same muted style, then the version. A public page has no paragraph; the full text is behind the control.
- Header: wordmark · search · event selector (events only) · settings gear (theme, times, dates). Nothing else. Under it, on public pages and not sticky, the fixed navigation (issue 899): Ledger · Events (`/events`, every public event, newest first) · Alliances · Players · Fight clock (once an event has 15-minute readings), one row that wraps, each link ≥ 44 px, the page's section underlined in plum and `aria-current`. `/` marks Ledger; an event opened at `/events/[id]` (the newest one too) marks Events (issue 1065).
- Main page, top to bottom: the title "Server 325 · Event Ledger" with the byline under the header (the 360 px header has no room for it) → the event's date and start time → `result-links` (D171; they replace the jump link of UX review B1) → status strip (the last-updated chip with the stale and failed counts on its line) and the capture window → legend → the ledger, by rank, with the viewer's chosen alliance highlighted if they picked one → the "Next update at …" chip → `movers` → nothing else. The next-update chip sits under the ledger, where "when does this change" is asked (UX review S1: the first card's top is at 480 px or less at 360 × 740; since 2026-11-28, D171, up to 561 px on a finished KvK, for the result links). The run buttons live on `/admin`.
- Every card and row is a link to the alliance page; the alliance page is members with the same row shape; the player page is the same shape over time. **One row shape, three depths** — learn it once.
- Back is the browser's back; breadcrumbs only on alliance and player pages, on `/events/[id]` (`Events › Event · Sat, Nov 21`, the way back to the list, issue 1065) (`Ledger › [OGs] OldGrandmas` on the player page, UX review N6) and on one alliance's view of the compare page (`Event vs event › [OGs] OldGrandmas`).
- Event vs event (`/events/compare?a=&b=`, D57): reached from "⇄ Compare" in the event page's title row (shown when two events have data), beside Exact numbers. Top to bottom: title, one line saying what the numbers are, the two-event picker, legend, the server's totals, then one `event-compare` card per alliance by ledger rank in the second event. An alliance's card opens its members view (`&alliance=`); a member opens the player page. The player view (`&player=<uid>`, #199) is reached from "⇄ Compare" in the player page's title row, beside Exact numbers (the player's two newest events); its title is the player's photo and name, linked to the player page, and one `event-compare` card follows the legend. The header's event selector reads "All events" there. In the title row, beside Exact numbers, "✕ Stop comparing" (the same framed link as "⇄ Compare") leads back to where the comparison started: the player page in the player view, the alliance's page in event B (A when B has no row for it) in an alliance's view, else event B.
- Member history (`/alliances/<union_id>/history`, D60): reached from "Member history →" in the alliance page's title row. Top to bottom: breadcrumbs (`Ledger › [OGs] OldGrandmas › Member history`), the alliance's badge and name, one line saying what a card is, the filter links (All · Joined · Left · Renamed · Kills), then one `member-history` card per roster, newest first, and "Older ↓" / "↑ Newest". The header's event selector reads "All events" there.
- The alliance page's title row ends with "Across events ↓", a jump link to that section under the member list; the section's heading row has "Back to top ↑" to the title row (issue #51). Both are ≥ 44 px; the jump link is left out when the section has no rows.
- No modals except the bottom sheet for the PIN; no tooltips that carry information; nothing on hover only.

## Mascot: the Granny Doctor

**As shipped (owner, Session 7 review, 2026-11-04).** She is drawn in the confident-nib line style (`docs/brand/DRAWING.md`) wearing the mark's wide brim: `GrannyStanding` sits small in the footer corner of the error pages and the player page; `GrannyTea` is the empty state. She is a supporting detail, never the focus. The error pages and the empty state lead with her things instead: the yarn ball she left behind (404) and an apothecary bottle broken in two (500, "Something broke on our side. Try again in a minute."). Earlier chunky and 2.5D chibi poses were rejected; the bonnet bust below is a character reference only.

An original character, ours: an old lady in a plague-doctor beak mask, bonnet or kerchief, a cane in one hand and a knitting bag in the other. Dignified, a little stern, funny because she is serious. A first bust of her (bonnet, ribbon bow, ruff), drawn as a candidate mark at the Session 7 mock and kept for the poses, is `docs/brand/granny-doctor-bust.svg`. Single-colour inline SVG, at most three poses (standing with the cane for the 404, dropping a bottle for the 500, pouring tea for the empty state). Game references are allowed as **allusions in copy** — the server number, "KvK", the game's terms — never as its art, characters or assets. Comic but serious: a joke a 40-year-old officer in Russia would also get, never a meme.

## Mark

The logo mark (owner's pick at the Session 7 mock, 2026-11-04): a plague doctor in profile facing left — hooked, riveted beak, goggle eye, cowl — under a wide-brimmed hat, with a ball of yarn and two knitting needles tucked into the hatband where a feather would go. `lib/brand/components/Logo.tsx`, single colour, in two cuts: `MarkLine` (the confident-nib drawing) at 96 px and up — brand sheet, link preview (an alliance page's preview is its badge and a player page's its photo in the player's avatar frame (D65) instead, as a small square beside the title: `app/_ui/preview.ts`), 192/512 px app icons — and the solid `Mark` below 32 px: the favicon (browser tabs blur the line detail) and the header's 40 px seal (mark at 24 px; 08zzt, #173 H3: the line mark at 20 px read as a scribble at 1×). The one exception, by the owner's choice, is the seal button, where `MarkLine` is pressed into red wax at 24 px. Clear space: keep a quarter of the mark's width empty on every side; in wax, the seal is the clear space.

## Overview

A guild ledger, kept by hand, in a plague year. The page is aged paper; the ink is near-black; the header is dark plum; a wax-seal red marks losses and warnings; yarn marks gains, bronze in daylight and gold by lamplight. Craft shows in the margins — a crochet lace border on the header, a ball of yarn in one corner, a teacup where there is nothing to show — and nowhere else. **The data table stays plain**: high contrast, tabular numerals, one-pixel rules, no texture behind a number. If an ornament ever competes with a number, the ornament goes.

**Key characteristics**

- Paper, not screen: flat `--paper` canvas, `--rule` hairlines, no gradients, no glow.
- Alegreya for page titles, the wordmark and error lines; Alegreya Sans 700 for section and card titles; Source Sans 3 for everything else, numerals always `tabular-nums`.
- Colour means something: sign of a delta, a warning, a neutral badge. Decoration never uses the accent colours.
- Square corners (`--rounded-none`) on tables and cards, `--rounded-xs` on controls; the one circle is the wax seal.
- Mobile first: designed at 360 px, cards below 640 px, every target ≥ 44 px, nothing hover-only.
- Dark mode is the same ledger by lamplight — swapped token values, nothing redesigned. It follows the system until the viewer picks a theme in the header's settings gear; that choice is kept in a `theme` cookie (per browser, never server state) so the server renders the right mode on first paint. The head carries `<meta name="darkreader-lock">` (2026-11-22) to ask Dark Reader-based "night modes", such as Brave iOS Night Mode, not to recolour either theme (Dark Reader documents the tag; that Brave honours it is not yet confirmed); our two themes are the only dark mode.

## Colors

Each colour is a token in `lib/brand/tokens.css`, light and dark, used as a Tailwind class (`bg-paper`, `text-seal`) or `var(--token)`. This list is what each one means.

- **Paper** (`--paper`): the page.
- **Ink** (`--ink`): all text.
- **Plum** (`--plum`): links, primary actions, focus rings.
- **Masthead** (`--masthead`): the public header bar, deep plum in both themes with wax-paper text, so the bar keeps its colour by lamplight instead of turning to the pale dark-mode plum (issue 473).
- **Burgundy** (`--burgundy`): the workspace header; each workspace may pick another accent from the `[data-accent]` set (D167), every one keeping wax-paper text at 4.5:1 (`lib/workspace-branding.test.ts`).
- **Seal** (`--seal`): negative deltas, errors, "stale", the seal button.
- **Yarn** (`--yarn`): positive deltas, highlights on public pages; in the officers' workspace, where nothing goes up or down, "needs a look" (see Workspace components). Bronze in daylight, gold by lamplight; a true mustard cannot reach 4.5:1 on paper, so the light value is kept for contrast and only the word changed (08zzt, #173 M1).
- **Sage** (`--sage`): neutral badges — `[TEST]`, "fallback source", "manual".
- **Rule** (`--rule`): borders and table rules.
- **Wax** (`--wax-*`): pigment, not a theme colour; see `wax`.
- **Rarity** (`--rarity-sr`, `--rarity-ssr`, `--rarity-ur`): only a hero's rarity tag on the squads card and the thin frame around its picture, in the game's own colours: SR blue, SSR purple, UR gold (D117). The tag's word always says the rarity, so the colour carries no meaning alone. As text each keeps 4.5:1 on paper and on the strongest squad's 5 % plum tint, in both themes.
- **Star** (`--star-yellow`, `--star-red`): only the five star icons of a hero on the squads card, in the game's colours: yellow for star levels 1–5, red replacing yellow from the left for 6–10 (D117). Small graphics beside a level said in words ("Star level 7 of 10" for screen readers), so 3:1 against paper and the tint in both themes. The red is not `seal`: five red stars mean a maxed hero, never a warning.

Rules: deltas are coloured by sign only; a colour that carries no meaning is not used. Text contrast ≥ 4.5:1, large numerals ≥ 3:1, checked in both modes and on the row tints a value sits on (light yarn was darkened three times to keep that: issue #25, 473 and 585, the last for "Needs help" on the desk's open row, plum 15 %). No gradients anywhere.

**The muted-text floor (issue 585).** Muted text is never lighter than ink at 70 % (`text-ink/70`: 5.72:1 on paper, 7.22:1 in dark), so the two themes pass alike; ink/55 and ink/60 are not used for text. A placeholder is the field's own text at 70 % (`::placeholder` in `app/globals.css`) and only a hint: every field has a visible label. Something past or set aside is never faded with `opacity`, which drops a row and its live buttons below 3:1: it says so in a word or a frame, at full contrast: an event whose time has come reads "· Started" in plum, then "· Ended" in ink/75 with its title at regular weight and ink/75 (`app/(private)/_ui/Ended.tsx`, written like "· Today"); a left-out row has a dashed frame; a day of another month in the month grid is ink/70 in a dashed frame. A disabled control is the one thing still dimmed. Values on the desk, the board and a member's page read at `body-sm` or larger; `label` stays for labels (tags, weekday heads, chart axes). An empty hero star is an outline at ink/70, not a faint fill.

## Typography

- **Alegreya 400** (OFL, Google Fonts via `next/font/google`, `display: swap`, subsets latin, latin-ext, cyrillic, cyrillic-ext, vietnamese, greek) — headings, the wordmark, empty-state and error-page lines. One weight with a calligraphic pen stroke that sits with Alegreya Sans and the drawings; synthetic bold is off (`font-synthesis-weight: none`). Never smaller than `display-sm`. Decided on 2026-11-10 (brand review H2): one display face that covers Latin, Vietnamese, Cyrillic and Greek, so no title falls back to a system serif per language; it replaced Young Serif (latin only). Chinese, Japanese, Korean and Thai titles use the serifs named after it in `--font-display`.
- **Alegreya Sans 700** (OFL, `next/font/google`) — secondary display: section titles (`display-md`), card titles and the empty-state line (`display-sm`). A calligraphic humanist sans whose pen-like strokes sit with the drawings.
- **Source Sans 3** (OFL) — body, tables, controls. Numerals are `numeral`: `font-variant-numeric: tabular-nums`, right-aligned, compact (`3.94B`, `+20.1M`) with the full value in a `title`/tap.
- **The Discord event picture** (D58) draws the same three families with next/og, from static TTFs committed in `lib/brand/fonts/` with their OFL licences: Satori reads TTF, OTF and WOFF but not the WOFF2 that `next/font` serves. A name's characters outside Latin, Greek and Cyrillic, and emoji, are left out of the picture so the renderer never downloads a font.
- Three families, each with one job (owner, Session 7 review; display face changed 2026-11-10): Alegreya (primary display), Alegreya Sans (secondary display), Source Sans 3 (text and numbers). No fourth. No italics for emphasis in headings, no all-caps display; `label` is the only tracked, uppercase style.

The scale's sizes, line heights and the label's tracking are the `--text-*` tokens in `lib/brand/tokens.css` (Tailwind `text-display-xl` … `text-label`); the families are `--font-display`, `--font-subhead` and `--font-body` (`lib/brand/fonts.ts`). Each step has one use:

| Step         | Face and weight                       | Use                                       |
| ------------ | ------------------------------------- | ----------------------------------------- |
| `display-xl` | Alegreya 400                          | Error-page line (the message is the page) |
| `display-lg` | Alegreya 400                          | Page title                                |
| `display-md` | Alegreya Sans 700                     | Section and header title                  |
| `display-sm` | Alegreya Sans 700                     | Card title, empty-state line              |
| `body`       | Source Sans 3 400                     | Copy, buttons, inputs                     |
| `body-sm`    | Source Sans 3 400                     | Timeline lines, help text                 |
| `numeral`    | `body` at 500, `tabular-nums`         | Every number in tables and cards          |
| `label`      | Source Sans 3 600, uppercase, tracked | Column headers, badges, small-caps notes  |

**Hierarchy on a page (Session 7b, owner's review: titles, labels, values, notes and metadata must read apart).** Five levels, each with its own face, weight or colour, so they separate without words:

| Level          | Style                                                                                    | Examples                                                               |
| -------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Page title     | Alegreya, `display-lg`, ink                                                              | "Server 325 · Event Ledger", `[OGs] OldGrandmas`, a player's name      |
| Section / card | Alegreya Sans 700, `display-md` (section) or `display-sm` (card), plum when it is a link | "Saturday, October 31", "Members", `[NSE] Natural Selection` on a card |
| Label          | `label`, ink/70                                                                          | MIGHT, KILLS, MEMBERS, START, column headers                           |
| Value          | `numeral`, ink; ranks `#n` 600                                                           | `4.37B`, `#3`                                                          |
| Change         | `body-sm`, 500, tabular, yarn / seal / ink/70 by sign, with arrow and sign               | `▲ +85.8M (+2.0%)`, `▼ −2 · −2 left`, `▲1`                             |
| Note, metadata | `label` or `body-sm` size, 400, ink/70                                                   | `Before 96.5M`, `Since previous ▲ …`, times, byline, breadcrumbs       |

Rules separate levels where weight and colour are not enough: a hairline (`--rule`) under a card's title row, around the legend, and above the Details panel; the drawn rule under the page title band.

## Layout

- **Spacing**: the scale `--space-xxs` … `--space-section` in `lib/brand/tokens.css`; nothing off it. Page margins follow the table below on the desk (`AppShell`); the public pages' frame steps up at 640 (`pageMain` in `app/_ui/page-frame.ts`).
- **Breakpoints**: `< 640px` the comparison table becomes one `stat-card` per alliance; `≥ 640px` the full table. One component, two layouts. Horizontal scroll only if twenty columns truly do not fit at 1280 — try first. The page layout changes at 768, 1024 and 1440 (below).

### Layout system (D122)

Mobile first does not mean phone only (owner, 2026-11-17, issue 412). A page is designed at 360 px and then laid out again at 768, 1024, 1280 and 1440, so tablets and laptops use their width and pages get shorter. One system for the desk, the members' board and the public pages, built from the layout components below, never from per-page grid classes.

**Widths.** Tailwind `sm` 640 stays the cards-to-table switch; `md` 768, `lg` 1024 and `xl` 1280 (Tailwind's default, kept) are the layout steps; one added breakpoint, `wide` 1440 (`--breakpoint-wide` in `tokens.css`), is used only for the extra table columns and the wider margin. Amended 2026-11-19 (coordinator, under the owner's carte blanche): the sidebar starts at 1280, not 1440, because most laptops are 1280–1439 wide.

| Width       | Desk navigation                       | Margin | Gutter | Content                                                                |
| ----------- | ------------------------------------- | ------ | ------ | ---------------------------------------------------------------------- |
| 360 – 767   | bottom tabs (today's five)            | 16     | 16     | one column; cards; `stat-card`s below 640                              |
| 768 – 1023  | `--rail`, icon over a label (2 lines) | 24     | 16     | one column, but paired blocks sit two-up (`Split even`, `CardGrid`)    |
| 1024 – 1279 | `--rail`                              | 24     | 24     | the ledger spread (main 2/3, margin column 1/3) or master-detail (7/5) |
| 1280 – 1439 | `--sidebar`, labelled, with sub-views | 24     | 24     | the same                                                               |
| ≥ 1440      | `--sidebar`, labelled, with sub-views | 32     | 24     | the same, content up to `--page-max`; extra table columns appear       |

- **Page width.** Content is at most `--page-max`, centred in what the navigation leaves. Prose (notices, Start here, help lines, a member's notes) stays within `--measure` (Baymard: 50–75 characters), and a form within `--form-max`, wherever the column is wider. Nothing is stretched to the edge of a 1440 screen.
- **Header.** The public (`--masthead`) and desk (`--burgundy`) bars stay full width, the public bar's lace in the same colour. Their content starts where the page content starts (after the rail or sidebar on the desk) and ends at the content's right edge.
- **The ledger spread.** At ≥ 1024 a page is a main column (2/3) and a margin column (1/3) on its right, divided by a 2 px ink rule, like the written page and the margin of a ledger. The main column holds the one dominant thing of the page (the ledger, the member list, the week, the notice being written) in drawn cards. The margin column holds what is read beside it — the figures, leadership, biggest changes, legend, counts, recent activity — as **margin notes**. A sticky margin never makes the page longer: it fits the window and scrolls on its own (issue 412 UX pass). The HTML order is always the phone order; grid areas move the margin column to the right, so a phone, a screen reader and the keyboard read the same order everywhere. The margin column is never on the left.
- **One dominant thing per page.** No row of equal-weight KPI tiles, no three equal cards across, no hero. If two blocks compete, one goes into the margin column.
- **Master-detail** (Members, Follow-up, Former members). At ≥ 1024 the list (7/12) and the open item (5/12, sticky) sit side by side; the open row is tinted plum 15 % with a 3 px plum bar; the open item is in the URL (`?m=<uid>`), so back and a shared link work. Below 1024 the same item opens in the `Sheet`. The detail pane is the sheet's content: one component, two containers. With nothing open the pane shows one muted line, never an empty frame. The keyboard moves through the list with Up and Down and the focus stays in the list; the pane's Close gives it back to the open row. Details in `MasterDetail`.
- **Tables grow by priority.** A `ResponsiveTable` declares each column's priority: always, from 640, from 1024, from 1440 (`wide`). Cards below 640; the head row is sticky wherever the table shows. Tables shown one under another set their number columns' widths so they line up. The name column truncates nothing: the name wraps, tags and numbers do not.
- **Page head.** Title and meta line on the left; the page's actions on the right from 768, on one row. Below 768 the one primary action shows and the rest go under "More ▾", so the first content row of a phone screen is the content, not six rows of buttons.
- **Nothing short wraps** (persona panel, round 2). A change keeps its arrow, value and percent on one line (`nowrap`; the percent goes under the whole change, never under half of it); a time, a count tag and a row's tag do not wrap; a long name ends in an ellipsis before its tag drops to a second line, and its full text is the link's accessible name. A row of sort or filter chips is one row that scrolls sideways inside itself when it is wider than its column, so no chip sits alone on a second line. Page actions that do not fit beside the title take their own row under it. A card's link ("Open Calendar") goes to the card's foot below 768, so the title keeps the line. _Note, 2026-11-28 (#908): the Members view switch wraps to a second row instead of scrolling, because a view hidden off-screen (Requests) was missed on phones._
- **Even rhythm in the margin column**: `--space-xl` above every margin note's head; a group of people in the margin (Leadership) is a list, and two-up only where each cell is at least 200 px wide.
- **Touch stays.** Rows are 44 px or taller at every width: tablets and touch laptops use the wide layouts too. No density switch, no hover-only control, no tooltip.
- **Desk navigation.** The five tabs stay the five destinations. On the rail and the sidebar each tab also lists its views, and "See what members see" sits under a hairline at the end, so every page is reachable from the frame at every width (issue 720). Below 768 the views are reached by the in-page `view-switch`; from 768 the in-page copies are hidden, so a view is offered once. The public pages keep their header: they have no destinations to rail.
- **Charts at wide widths (D68).** A chart takes the width of its column, never the page: in the main column at most 8 of 12 columns, in the margin column its full width. Names and figures follow D172 point 5, and numbers stay beside the chart; where the margin column exists, the chart's numbers sit beside it rather than under Details. A wider chart gets more room for its words, not fatter bars or more tap points.
- **Touch**: every interactive element ≥ 44 px; focus ring `--plum` 2 px with 2 px offset; on a Details bar (the `details-bar` class) the ring goes round the framed "Details ▾" control only, never the whole bar (issue 125); everything reachable by keyboard.

## Elevation & Depth

| Level    | Treatment                               | Use                                                               |
| -------- | --------------------------------------- | ----------------------------------------------------------------- |
| 0 — flat | 1 px `--rule` border, no shadow         | Rows, tables, inner boxes                                         |
| 0 — card | `drawn-card`: soft drawn frame in ink   | Section cards (D116)                                              |
| 1 — lift | `--sheet-shadow`, offset in `Sheet.tsx` | The bottom sheet (PIN, confirm); the More menu's list (downwards) |

Depth comes from the paper/plum contrast and hairlines, never from shadows or blur. The one drawn depth cue is the primary button's hatched shading: a pen-hatched block behind its solid face (`.ink-button` in `app/globals.css`), which the face slides into when pressed.

## Shapes

| Token            | Shape  | Use                          |
| ---------------- | ------ | ---------------------------- |
| `--rounded-none` | square | Tables, cards, sheets, pages |
| `--rounded-xs`   | barely | Inputs, badges, buttons      |
| `--rounded-seal` | circle | The wax-seal button only     |

Paper does not have rounded corners.

## Components

The whole list. Anything else is a composition of these; a new one needs a line here first. Each line says what the piece is for, where it lives and the rules a caller must keep; how it looks is the component itself and `/brand`.

- **`header`** — `SiteHeader`: wordmark (the short name, "Ledger", below 640 px) + lace border + event selector + settings gear, nothing else. Sticky and compact on phones; one row of 44 px controls at 360 px in every language, so below 420 px the search link is the magnifier alone (its word stays for screen readers, D49).
- **`event-selector`** — the header's `<details>` list of events (`app/_ui/SiteHeader.tsx`, D49). Closed it shows the date only, so it never wraps; its accessible name carries the full title. Reads "All events" on pages that span every event.
- **`theme-switch`** — one 44 px `role="switch"` button, accessible name "Dark mode". Only in /brand's own header; the site has the theme inside `viewer-settings` (D38).
- **`viewer-settings`** — the settings gear, the header's last control (`app/_ui/ViewerSettings.tsx`, D38): Language (a native `select`, each language in its own name, D48), Theme and Times as `radio-field`s, Dates as a `select`. Each choice is a one-year cookie, never server state. On /admin it holds Theme only.
- **`stat-table` / `stat-card`** — one `StatTable`: table ≥ 640 px, cards below. Rows ≥ 44 px, numerals right-aligned. The card is simple (rank, picture, `[TAG] Name`, then Might, Kills, Members or Level with their change); the full figures open under a framed "Details ▾" whose summary carries the row's name for screen readers. At ≥ 640 px each value keeps its label as screen-reader text. A card whose After failed keeps its Before figures and shows their time where the change would be (S3).
- **`event-compare`** — the compare page's card (`app/_ui/EventCompare.tsx`, picker `app/_ui/ComparePicker.tsx`; D57, #177): `history-row` turned on alliances or one player, a line per event and a difference line under a hairline. A missing side reads `—`. The picker works without JavaScript: the URL is the link to share.
- **`history-row`** — the player page's row per event (`PlayerAcrossEvents`): the same card and Details control, turned on its side, each line headed by the time its values are from so the two changes read apart. Below 768 px the percent goes under the change.
- **`alliance-statement`** — the alliance page's "Statement and joining" card (`app/_ui/AllianceStatement.tsx`, D128). The alliance's own text keeps its `lang` and `dir="auto"`, stays within `--measure`, has no clickable links, and is cut at six lines at 360 px behind a 44 px "Show all". With no read, no card.
- **`member-history`** — one stored roster (`app/_ui/MemberHistory.tsx`, D60), a native `<details>` card that starts closed with a ≥ 44 px summary and loads on first open. The same card at every width.
- **`line-chart`** — `LineChart` (`app/_ui/charts/LineChart.tsx`, D68, D158): a line over time in inline SVG; every word and number on it is HTML, never SVG `<text>`; `role="img"` named by its first and last value, its numbers always in text beside it. Colours by token, the same in both modes.
- **`player-progress`** — the player page's growth card (`app/_ui/GrowthCard.tsx`, `app/_ui/PlayerProgress.tsx`; issues 822, 824): the shared `GrowthCard` with one small `line-chart` per measure. With no daily series, no card.
- **`live-strip`** — `LiveStrip` (`app/_ui/LiveProgress.tsx`, #307, D69): only while an event runs. A plum `Chip` with the `so-far` words; the pulsing dot stays still under reduced motion. While live there is no `Last updated` chip.
- **`result-links`** — `ResultLinks` (`app/_ui/ResultLinks.tsx`, D171): near the top of an event's pages, one `drawn-frame-soft` button per section the page has, each ≥ 44 px, two to a row below 640 px, each ending in ↓ because every link goes down the same page.
- **`in-place`** — `QueryForm` and `InPlaceLink` (`app/_ui/InPlace.tsx`, D171): a filter that changes its own page without loading a document; its loading dot keeps its space, so nothing moves. Without JavaScript they are a GET form and a link.
- **`coverage-note`** — `CoverageNote` (`app/_ui/CoverageNote.tsx`): above each ranking or total that lacks some of the event's alliances, saying how many it covers and naming the others by tag, with no reason.
- **`so-far`** — `SoFarLine` (`app/_ui/SoFarLine.tsx`, #931, D69): the line over every figure of an event with no End, with its words from `waitText`, so every page says it alike and "Next update" never shows a time that has passed. `LiveRefresh`'s no-connection line is a status message that moves nothing.
- **`chart-bar`** — `Bar` (`app/_ui/charts/Bar.tsx`, D158): the shared component for simple columns and bars, until an approved replacement; a bar chart it can't draw may use another approach under D172 and still follows D158's null, zero and scale rules. The bar is `aria-hidden`; its words are the row's own text or an `sr-only` span, never an `aria-label` on a non-interactive element. A share is drawn against its whole (members, a cap, 100 %), never the busiest row.
- **`server-pulse`** — `Pulse` and the standings (`app/_ui/LivePulse.tsx`, `app/_ui/LiveProgress.tsx`, `app/_ui/LiveStandings.tsx`, #307, D68, D69): the server's kills per reading interval as HTML bars, at most 24 px per bar. Ordinary bars are plum at 60 % (3:1 against the paper in both modes); a hollow dashed stub is an interval the game sent no update for, and a hairline one with no comparison or 0 kills. Each kind of bar has its words in a legend, the busiest span is named in text, and the numbers are in Details.
- **`details-table`** — what "Details" opens, the same at every depth (`DetailTable` in `app/_ui/DetailLines.tsx`): one small table, a row per figure, the two moments as column heads in words, then `Change` (no percent: the card has it) and `Rank`. Tabular, right-aligned.
- **`delta-up` / `delta-down`** — `value · ±delta with arrow · ±%` in `numeral`, coloured by sign (three channels); a negative change with members gone carries the `member-mark`.
- **`member-mark`** — a footnote `*` after a Might or Kills change that fell while members left (`fellWithLeavers` in `app/_ui/event-rows.ts`). `aria-hidden`, with the legend words as screen-reader text; the legend lists it only on a page that shows one. Not `±`, which already means "change".
- **`status-strip`** — two `Chip`s (`lib/brand/components/Chip.tsx`): `Last updated at …` (`Last update failed at …` when the run failed) and `Next update at …`, replacing every status sentence. The time chip is never red (a red chip made readers distrust the one time the page gives); stale and failed counts sit beside it in seal, each only when non-zero. Quota and run errors are on `/admin`, never here. Under it, `CaptureWindow` gives the event's Start → End window.
- **`legend`** — one line under the page title (`Legend` in `app/_ui/Status.tsx`). Nothing else explains a symbol; `○` means stale only.
- **`rank`** — `#n` before the picture on every card and row, with its movement (`Rank` in `app/_ui/Num.tsx`); an alliance that could not be ranked reads `#—` and sorts last.
- **`as-of`** — `AsOf` (`app/_ui/AsOf.tsx`, issue 1034): the one line that says how old a figure is, beside it as real text, never a tooltip. Its words come from `asOfText` (`lib/tracker-time.ts`), the reading's own tracker time, never our read time; the desk's from `lib/private/as-of.ts`. A Start read late adds one line in the same style (`lib/late-start.ts`, issue 960). A missing time shows nothing.
- **`alliance-summary`** — the alliance page's totals as one band under the legend, not a card that repeats the page title: Might · Kills · Members, the rank and the same `details-table`.
- **`player-summary`** — the player page's band, a variant of `alliance-summary`: Might · Kills · Level (the game's word, D52), no change line and no rank, with the time its figures are from.
- **`member-filter`** — the alliance page's member controls (`app/_ui/MembersExplorer.tsx`, rules in `app/_ui/member-views.ts`): name search, sort chips in one row that scrolls below 640 px, a might range, a `✕` chip per active filter, and "Show all (n)" after the first 20. With one roster only, nothing that needs a change shows.
- **`breadcrumbs`** — alliance and player pages and `/events/[id]` only (`app/_ui/Breadcrumbs.tsx`); inline text on 44 px lines, nothing truncated, each link ≥ 44 px tall and wide. A page's own name is its title, not a last crumb.
- **`leadership`** — the event alliance page's Leadership section (`app/_ui/Leadership.tsx`), folded at the page's foot: the R5 leader, then each titled R4 officer, one card each that links to the player page; DOM order is reading order. Ranks come through `lib/queries/leadership.ts`, which selects only uid, `rank_code` and `rank_label`. The member list is unchanged by it.
- **`movers`** — the event's biggest gains and losses (`app/_ui/Movers.tsx`, `app/_ui/mover-lists.ts`, `compute.topMovers`; #70, D53, D54): one card of segmented tabs, each with its drawn mark (`lib/brand/components/MoverMarks.tsx`), arrow and the game's word, 44 px, with the WAI-ARIA tabs keys. Each row is a 44 px link whose name reads as a `text-link`. An empty list reads `—` or says why. No sentences, no chart.
- **`role-mark`** — alliance roles as one drawn mark (`lib/brand/components/RoleMark.tsx`, D50): the crown in plum for R5; a titled R4 in sage with the drawing of the title's slot, picked from the title text. The shape says which title, the colour only "officer"; the role's word is read out (`sr-only`).
- **`my-alliance`** — "My alliance" (`app/_ui/MyAlliance.tsx`): a per-viewer choice in `localStorage` only; the chosen row is tinted yarn at 5 % with a 3 px yarn bar, light enough that every text pair on it keeps 4.5:1 in both themes.
- **`alliance-badge`** — the alliance's emblem (`/img/badge/[id]`, D22) beside its tag; without one, or when it fails to load, the drawn `NoBadge`, never a broken-image icon. `AllianceBadge` in `app/_ui/Pictures.tsx`.
- **`avatar`** — the player's photo (`/img/avatar/[uid]`) in the soft drawn frame, or in the game's avatar frame when known (D65, D66); without one, or when it fails to load, `NoPhoto`. `PlayerAvatar` in `app/_ui/Pictures.tsx`. Photos and badges are content, not ornament, so they may sit on rows and cards.
- **`badge`** — sage neutral chip: `[TEST]`, source, manual. Never red or yellow.
- **`wax`** — one hand-drawn wax seal in three tones (`Wax`, `WaxedMark`): `seal` red for confirm/destructive, `paper` ivory for the header logo, `yarn` gold spare. Wax is pigment, not a theme colour (08zzt, #173): the ivory and red tones and their inks are the `--wax-*` tokens, the same in light and dark; only `yarn` follows the theme.
- **`seal-button`** — the wax seal: destructive or confirming actions (`/admin`'s runs). Circle, ≥ 44 px.
- **`button-primary`** — plum, hatched shading behind it (`.ink-button`); one per view at most. The face stays solid so the label keeps its contrast. `Button` / `buttonClass("primary")` in `lib/brand/components/Button.tsx`.
- **`button-secondary`** — paper face, plum label, inside the drawn frame (`.frame-button`; a plain 1 px border where the browser lacks `-webkit-mask-box-image`). `Button variant="secondary"` / `buttonClass("secondary")`.
- **`text-link`** — the one look for every link that is words (issue 232): `TextLink` in `lib/brand/components/TextLink.tsx`, or `.text-link` for an in-page anchor or a plain `<a>`. Underlined, so it reads as a link without colour alone. A name link in a list row is stretched over its row (issue 905), and a control of the row's own takes `relative z-10` above it. Links that are whole rows or icons take `.tint-button`; links styled as buttons take `buttonClass`.
- **Hover and press (issue 232)** — every enabled interactive control has the pointer cursor and a hover and a press state; a disabled one has neither. The looks come from the brand classes, never from per-call-site `hover:` utilities: `.ink-button` and `.frame-button` for buttons, `.tint-button` for controls too small or plain for a full button, `.text-button` for buttons that read as links, `text-link` for links. Hover tints only where the device hovers (`@media (hover: hover)`) and never carries information. `/brand` shows each kind at rest, hovered and pressed.
- **`input`** — paper field inside the soft drawn frame (`.drawn-field`, also on `<select>`); PIN uses `inputmode="numeric"`. A checkbox is always a `check-field`, never a bare `<input type="checkbox">`. Frame, check and arrow are token data URIs in `tokens.css` (form controls take no pseudo-elements).
- **`check-field`** — `CheckField` (`lib/brand/components/CheckField.tsx`): a `.drawn-check` box, a label and an optional one-line help saying what ticking it changes; `row` for forms (≥ 44 px; a disabled one says why), `chip` beside a page title. Use it for any on/off setting.
- **`radio-field`** — `RadioField` (`lib/brand/components/RadioField.tsx`): one option of an exclusive choice with its label and a one-line help; the whole frame is the ≥ 44 px target; the chosen option is tinted so a hovered row never reads as a second choice (D113). Use inside a `<fieldset>` with a `<legend>` and one `name`, instead of a select when there are three options or fewer.
- **`drawn-card`** — a section card (`.drawn-card`, `app/globals.css`, D116), for every block that stands on its own, on the desk, the board and the public pages. Rows inside keep `--rule` hairlines; a card never sits inside a card; keep at least `--space-sm` between cards, because the frame's tails reach outside.
- **`notice`** — `Notice` (`lib/brand/components/Notice.tsx`), `role="status"`, tones `ok`, `busy`, `fail`, `info`; the words always say the state too. For the outcome of a press and for what is running; not for validation under a field.
- **`fact-list`** — `FactList` (`lib/brand/components/FactList.tsx`): label and value pairs, one per ruled line, for a summary of settings or state. Numbers that need columns are `stat-table`.
- **`exact-toggle`** — "Exact numbers" (`app/_ui/ExactToggle.tsx`): a compact toggle at the right of the page's title row, in the same place on every page.
- **`drawn-rule`** — a pen hairline (`<hr class="drawn-rule">`) for section dividers and the footer top; the data table keeps plain 1 px rules.
- **`bottom-sheet`** — PIN entry, confirmations and forms; the only shadow. `Sheet` (`lib/brand/components/Sheet.tsx`) is the one component: a real `<dialog>`, modal when an action asks (focus moves in and returns, `data-initial-focus` gets it first, Escape calls `onCancel`), a centred card from 640 px, `gate` for an in-flow card; `role="alertdialog"` for a question. `ConfirmSheet` and `PinSheet` are built on it.
- **`empty-state`** — the Granny Doctor with her tea + one `display-sm` line ("Nothing recorded yet. The kettle is on."). `app/_ui/EmptyState.tsx`.
- **`search-pending`** — a player search running longer than 300 ms: `GrannyLedger` + one `display-sm` line in a `role="status"` region; header, title and field stay (`PlayerSearch`). A quicker answer shows no drawing.
- **`search-empty`** — a search with no match: `GrannyEmpty` above one `display-sm` line, below the form so the field stays in view; its own drawing, so it does not repeat the pending one.
- **`admin-section`** — `AdminSection` (`app/_ui/admin/parts.tsx`, #91): every `/admin` section in a flat 1 px `--rule` frame (elevation 0), a title row, one help line, then the body; a group title inside is `display-sm`, never an off-scale size. Lists use a framed card per row below 640 px. An error has what it means and what to do under its text, then a closed Details (`ErrorDetail.tsx`, D61) whose long text wraps, so the page never scrolls sideways at 360 px.
- **`status-fact`** — `Fact` (same file): a `label` label, the value with its state chip, an optional note; two columns from 640 px. A state is a `StateChip` in the `status-strip` tones, with its word.
- **`cost-tag`** — `CostTag`: beside every admin action, what pressing it spends. Facts carry no cost tag; an action always does.
- **`live-indicator`** — `LiveIndicator` with the drawn `LiveCandle`, at the right of the admin nav, `role="status"`, its word always beside it. Still under reduced motion. Not a control. Its data comes from `RunWatch`, the admin area's one poller.
- **`round-phase`** — each phase of the manual round as a `StateChip` that says what to do next (#91, D55, `roundPlan` in `app/_ui/admin/ManualSection.tsx`). Only the next step is a seal; a done phase is a "Record again" button whose one confirmation names what it replaces and what it costs.
- **`timeline`** — `run_logs` rows (`app/_ui/admin/RunLog.tsx`) under the `run-trace`, headed "Log".
- **`run-trace`** — `RunTrace` (`app/_ui/admin/RunTrace.tsx`, #94): a run's upstream calls, cards below 640 px and a table above, like `stat-table`; the slowest call is marked with a word, not colour alone. Nothing in it is a control.
- **`error-page`** — 404 "Grandma wandered off." and 500 "Something cracked.": the `display-xl` line is the page; the Granny Doctor is a small detail beside it, one inline SVG and one CSS keyframe loop each (`app/_ui/ErrorPage.tsx`).

Ornament budget: header lace border, one footer corner per page (the yarn ball, or the Granny Doctor on the error and player pages), the seal buttons, the primary button's hatching, empty states, the search's pending state, error pages, the admin live candle, favicon, and the members' board's thank-you note card (owner, 2026-11-17, D114: the one card that carries an ornament, a seal and the yarn ball, because it holds a letter and never a number). All of it is drawn in one hand: `docs/brand/DRAWING.md`. Never behind numbers, inside cells, on cards, as backgrounds or dividers. Every ornament is an original single-colour inline SVG under 4 KB (4,096 bytes as rendered into the page), `aria-hidden`. Nothing from the game.

## Layout components (D122)

The layout system above, as components in `lib/brand/components/layout/`, shared by the desk, the members' board, /admin and the public pages. They are presentational server components: words come in as props (each caller passes its own dictionary's strings), they read no data and import nothing from `app/` or `lib/private`. A page composes them; a page adds no `grid-cols-*`, `max-w-*` or breakpoint classes of its own for its frame (cards and rows inside keep theirs). Every public page takes its frame from `app/_ui/page-frame.ts` (`pageMain`, `frameWidth`, `barWidth`); a page moves onto the wide frame in its own PR (`wide` on `SiteHeader`, `SiteFooter` and `pageMain(true)`; on the desk, `wide` on `SignedInFrame`). The pure rules (column priorities, the phone's actions, the sidebar's rows) are in `layout-rules.ts` with their tests.

- **`AppShell`** — the page frame: the bar, the navigation for the width (bottom tabs below 768, `NavRail` 768–1279, `NavSidebar` from 1280) and `<main>` with the margins and `--page-max` (`legacyWidth` keeps `--legacy-max` until a page is laid out). Keeps the safe-area insets and the bottom padding for the tabs below 768.
- **`NavRail` / `NavSidebar`** — the desk's five tabs on the side, each with its views and the `footer` links; the current one carries `aria-current` and a plum bar and tint; every item 44 px or more, words never hyphenated. The desk's items and words are in `app/(private)/_ui/DeskNav.tsx`.
- **`PageHead`** — title (`display-lg`), one meta line, optional breadcrumbs, and an `actions` slot: on one row at the right from 768; below 768 the `primary` action shows and the rest go into `MoreMenu`.
- **`MoreMenu`** — a `<details>` "More ▾" of 44 px rows, closing on a choice and on Escape. For secondary page actions on phones only; never for navigation. An action that opens a sheet is a plain button naming its sheet, and the page holds the sheet once (`PageActions.tsx`), because `PageHead` draws every action twice.
- **`Spread`** — the ledger spread: `main` and `margin` slots, one column below 1024, then 2/3 and 1/3 with the 2 px ink rule. `marginFirst` changes only the phone order; `stickyMargin` puts the notes in a `MarginPane` that fits the window and, when taller than it, is a keyboard-scrollable region named by its heads; `even` gives two equal columns from 768; `wideMain` is for a main column that holds a wide table (not with `stickyMargin`). The HTML order is the phone's.
- **`MarginNote`** — a block in the margin column: a ruled head (`label` over a 2 px ink rule) and hairline rows, no frame; below 1024 it wears the `drawn-card` frame, so a phone still sees cards.
- **`CardGrid`** — equal cards in columns of at least `--card-min`. Reading order is row by row, so it is for items without an order; ordered lists (the members, a week's days) stay one list.
- **`MasterDetail`** — `list`, `detail` and an optional `margin` slot, the open item from the URL; below 1024 the caller's `Sheet` opens the detail, from 1024 the same `Sheet` with `pane` is sticky beside the list. The address, the width and the arrow keys are in `app/(private)/_ui/open-member.ts`.
- **`ResponsiveTable`** — the `stat-table` rule made general: columns with a `priority` (`always`, `sm`, `lg`, `wide`), a card renderer below 640, a sticky head row, numerals right-aligned and tabular, rows ≥ 44 px. With `onRow` a press anywhere on a row opens it; the row's button in its first cell is the keyboard's way in.
- **`Measure`** — wraps prose to `--measure` and forms to `--form-max`.
- **`PageIndex`** — a long page's sections as 44 px jump links, each with its state in words; a state that needs a look is yarn with a dot and is read out (issue 585). It goes in a `MarginNote` ("On this page"). Yarn only for what stops something working, never for an optional thing not set (D75).

## Workspace components

The officers' workspace (`/w/[slug]`, D71) uses the components above plus these. Build new screens from them; a new kind of control needs a line here first.

- **Workspace header** (issue 907) — on the desk and the members' board, one row at 360 px in every desk language: the workspace's icon (D167), the name, the alliance's tag, "?" on the desk, and the account button. It wraps only when the name's longest word does not fit (200% text).
- **Account sheet** (issue 907) — `AccountSheet.tsx`, the sheet frame titled "Account", not `MoreMenu` (More is never for navigation): who is signed in, Language and Theme as `radio-field`s, the desk's settings, and Sign out last and apart, which still asks first when text is not saved. The board's sheet gets only its own words (`account-words.ts`).
- **Sheet frame** — every workspace sheet is `Sheet` (`lib/brand/components/Sheet.tsx`) with `title` and `words` (`sheetWords(t)`, `app/(private)/_ui/sheet-words.ts`):
  - a sticky title row with a 44 px Close (×); the title takes the first focus only from code and draws no ring; a child marked `data-initial-focus` goes first;
  - with `primary`, a sticky bar at the bottom: the main action first and widest, `button-primary`, then Cancel (or `secondary`), `button-secondary`; `note` above them says why the main action is off or the last error. A sheet without a main action has no bar. A sheet that shows a member's facts puts its two fact actions in the bar (`factsActions`, `MemberCards.tsx`), so they stay in view;
  - the sheet scrolls as one; the title row and the bar stay put. Its scrollbar, the page's and a scrolling margin pane's, is thin and never hidden: on a desktop it is how a sheet shows there is more (`app/globals.css`);
  - `dirty` (`changedFrom` in `sheet-close.ts`): every way out asks "Discard your changes?" first, with "Keep editing" as the main button;
  - each modal sheet owns one history entry at the same address, so back closes the sheet on top and never leaves the page (`sheet-close.ts`).
- **Question** — before anything is thrown away or deleted: `AskSheet` (`app/(private)/_ui/AskSheet.tsx`, an alertdialog) or, in a list, the same question inline under the row. The safe answer comes first as the main button and takes the focus; the destructive one follows as `button-secondary`. Nothing is deleted on one tap. A record's delete (D123) is `DeleteButton` (`DeleteRecord.tsx`): the question with "Keep it" first, then `UndoLine` with a 44 px Undo for 10 seconds.
- **Field** — every text field, select and textarea is `FIELD` (`lib/brand/components/controls.ts`): `.drawn-field`, 44 px or taller, `body` text. A field with an error sets `aria-invalid`, its frame turns seal (`--frame-field-error`) and the error line under it is seal and bold. No `border-*` of its own.
- **Numbers and times** — a number an officer checks against the game is shown with grouped digits under its field; the field and the database keep plain digits. Every time is 24-hour. A time field is `TimeInput` (`app/(private)/_ui/TimeInput.tsx`), never `type="time"`, which an English iPhone shows as "04:39 AM". A number with a unit is `SuffixInput` (`app/(private)/_ui/SuffixInput.tsx`). A focused field in a sheet scrolls clear of the bottom bar and the iPhone keyboard (`revealFocused` in `Sheet.tsx`).
- **Button and tag** — something to tap is a button: `button-primary`, `button-secondary`, or for a small one or a toggle chip `chip()` (`controls.ts`, 44 px; pressed chips fill plum). A tag only describes and must not look tappable: `Tag` (`lib/brand/components/Tag.tsx`), no frame, no fill, no 44 px box. Tones: `neutral` sage, `attention` yarn, `progress` plum.
- **Language editor** — the notices editor and Start here draw the same parts (`LanguageEditorParts.tsx`, `EditorSaveBar.tsx`, `LanguageTabs.tsx`, D116): one tab per desk language with its state in words (four tabs wrap to a second row at 360 px), the sticky save bar (Save first and widest, Cancel asks first). While one is open the bottom tabs are hidden. Both keep unsaved text on the device and warn before the page is left.
- **Card tabs** — the member card's tabs (`MemberCardTabs.tsx`, D136): four across at 360 px, each 44 px, the WAI-ARIA tabs pattern; the header above them and the sheet's bar stay the same on every tab.
- **Copy with its line** — a copy button whose result is not obvious says under it, always shown, what it copies, tied with `aria-describedby` (D116).
- **Week strip** — the members' board's seven days (`BoardStrip.tsx`, D116): a 7-column grid of at least 45 px per cell at 360 px; the count in words for screen readers; a legend line under it when the week has events. Each event's card puts the viewer's time first, then server time.
- **View switch** — two or more views of one tab (D107): links drawn as `chip()` in a `nav`, the open one pressed with `aria-current="page"`, each view at its own address.
- **Fold and long lists** — the desk's one fold (`Fold.tsx`, issue 489, #975): a native `<details>`, closed at first, its summary at least 44 px saying what is inside; it works with JavaScript off and with find in page. A long list shows its first rows and folds the rest in the same order (`FirstThenFold`); a week list shows today and later first and folds the earlier days (`TodayThenEarlier`).
- **Read status bar** — under the page head on every desk page, officers only (`ReadStatusBar.tsx`, D135): a `<details>` with a 44 px summary, hidden when no tracker read has anything to say; each line says what and how far, in counts and server times only.
- **On/off** — `check-field`, the same control for the same question everywhere. No toggle switch, no pill.
- **Save row** — a settings card that changes something for the whole alliance saves with its own button (`SaveRow.tsx`, issue 585): Save off while nothing differs, the unsaved count in yarn, the refusal in seal, and a warning before the page is left with changes waiting (`useLeaveWarning`). A tick is never a save of its own on a card that has this row.
- **In-place help** — `HowTo` (`HowTo.tsx`, issue 585): a how-to behind a 44 px summary, open by default while the step it explains is still to do.
- **Mark pair** — a roll call tile (`RollCallMarks.tsx`, `RollCallGrid.tsx`, D103): the name, the mark in words as a `Tag` ("Not set" while there is none, so the tile keeps its height), and two 44 px `chip()` toggles ✓ and ✗ with `aria-pressed` and the kind's word in their names; the same button again clears. Tiles never move under a tap. The sticky bar under them (`RollCallRest.tsx`) names the count and the default, keeps a focused control clear of it (`scroll-padding-bottom`), and offers a 44 px Undo after the tap.
- **No data** — `NoData` (`app/(private)/_ui/NoData.tsx`, D75): a missing value is a small muted dotted circle, never a bare "—" and never 0; screen readers hear "No data", and nothing depends on hover. `withNoData` draws it in the server's strings. Missing data never counts against anyone.
- **Note card** — the members' board's thank-you (`BoardThanks.tsx`, D114), the one place the workspace looks handwritten: the drawn pen frame in yarn, a warm paper tint, the red wax seal and the ball of yarn. Only for words an officer wrote to members, never for data.
- **Colour meaning in the workspace** — yarn means "needs a look": a member to check in with or who needs help, a doubtful match in a draft, an open theft, a notice out of date, a value not saved yet, a conflict to settle. Seal is an error or something lost. Plum is an action or something under way. Sage is a neutral tag. The public pages keep yarn for gains.

## Motion

Only where it carries meaning or a smile: the error-page illustrations (one keyframe loop each, 2–4 s), the search's pending magnifier (one 3 s loop, shown only after 300 ms of waiting), the freshness dot while a run is live, the admin live candle while a run is in progress (flame sway 0.9 s, glow flicker 1.3 s; `live-indicator`), the bottom sheet entering (200 ms ease-out). Everything stops under `prefers-reduced-motion: reduce`. No page-load animation, no parallax, no shimmer skeletons; a wait elsewhere is a plain "Loading the ledger…" line.

## Voice

Short, dry, grandmotherly. Written in English; the public pages also read in 17 other languages (D48), each translation in the same voice, with Might, Kills, Members and Level kept in English. The ledger belongs to the server and is _kept_ by the Old Grandmas — that is the branding's place: the product is "Event Ledger" (the wordmark in the header, the page `<title>`, the Discord picture's footer; translated with each language's word for ledger, `site.ledger`), the title band "Server 325 · Event Ledger", byline "kept by the Old Grandmas" in the header and footer, the mascot in the margins. Another alliance reading it should feel invited, not visiting. Columns "Might", "Kills", "Members". States: "Nothing recorded yet. The kettle is on." · "The ledger is closed for today (quota exhausted)." · "Grandma wandered off." · "Something cracked." No exclamation marks, no emoji, no "Oops", no "Awesome".

## Do's and Don'ts

### Do

- Lead with paper and ink; let plum, seal and yarn each mean one thing.
- Keep every number in `numeral`, right-aligned, compact, full value on tap.
- Put craft in the margins: header, corner, seals, empty states, error pages.
- Design at 360 px first, then lay the page out again at 768, 1024, 1280 and 1440 (D122); screenshot 360 / 768 / 1024 / 1280 / 1440 in both modes.
- Change a token's value only in `lib/brand/tokens.css`, and its role here in the same commit, when a decision changes.
- Run the ten-second test with a real member who reads no English before calling a page done.

### Don't

- Inter, Roboto or system-ui for display; a fourth typeface for anything.
- Gradients, glassmorphism, blur, glow, `shadow-lg`, `rounded-2xl`, pill buttons.
- Hero sections, three-column feature grids, numbered "01 / 02 / 03" labels, italic accent words.
- Emoji or sparkles in UI copy; generic illustration packs.
- Paragraphs on public pages; status as prose; a label longer than two words; information that exists only in a tooltip or only in a colour.
- A dark mode that is a different design; a component that exists only once and only here.
- A page's own grid, max-width or breakpoint classes for its frame; a margin column on the left; a row of equal KPI tiles; content stretched to the edge of a wide screen (D122).

## Validation (owner, 2026-11-16 to 2026-11-21)

- **People first (D75).** Every workspace feature makes the day easier for leadership and members; nothing punishes people. Thanks come first. Missing data is "no data", never 0, never flagged and never in a comparison. No ranking of people and no automatic consequences. Real signals reach the leadership as check-in reasons with their evidence, and the leadership decides. Check every screen, string and persona test against this.
- **Design freedom.** Designer and frontend personas may rethink a layout, or add a reusable component to this system, instead of patching a page.
- **Three checks before a design change is built.** A change to how something is presented or used is built only when all three agree, and the PR records the evidence:
  - the user personas, officer panel first;
  - real usage in PostHog, read only: pageviews, events and drop-offs for the screens touched;
  - a product-strategy persona.
- **Measure before building.** For M and L work, and for S work that adds a desk feature or action, the product-strategy persona reviews the issue's "What will we want to measure after release?" field before building, or proposes the events when it is empty (CONTRIBUTING.md § Working rules, "Analytics plan, every change").
- **Every persona panel includes a product-strategy persona.** It proposes changes and new uses of the data, not only critique.
- **The officer panel.** Experienced players of this kind of game, aged 20s to 50s, from several countries, some native English readers and some not. They are not novices, but they lack our context about the platform. Don't over-simplify, and don't leave things implicit. Every flow is clear; where it can't be, add in-place help (a hint, a short guide, a GIF or a video). Check reading level, contrast and text size for older eyes.
- **Panels see real public data, locally, and never private fields.** A persona panel is an AI request, so the CLAUDE.md roster-fields rule applies. Panels may see real public data (names, might, kills, what the public pages show) on the local machine. They never get `x`, `y`, `online`, `last_online_at`, `joined_at`, `daily_*`, `active` or `avatar_url`, not even locally (`.claude/rules/private.md`). Nothing a panel sees is committed, published, logged or posted, and the raw files are deleted afterwards.
- **UX review before the owner.** Every chart or visualization PR gets a designer review of the real app and the Discord render, and its fixes land before the owner reads the PR. It covers:
  - phones at 360, 390 and 412 in WebKit and Chrome;
  - tablets in portrait at 600 to 820, and in landscape at 1024 and 1180 (iPad in WebKit);
  - 1280;
  - light and dark;
  - a long-word language.

  It checks overflow, 44 px targets, contrast, truncation, and the one sentence a reader should take away in 3 seconds. A problem at a phone width blocks the PR; one that shows only at 640 px or wider is secondary. Lead with the answer and keep controls compact.

- **First-glance test (owner, 2026-11-21, issue 585).** Every screen, route, component, modal and feature is checked this way before it ships. Each persona gets a real question the screen exists to answer ("Do we have shields recorded for today's raid?", "Who do I still need to remind?", "Is this the right raid?") and sees only the first viewport at 360 × 780 for about 5 seconds: a screenshot of the first screen, nothing below it. The persona says what they conclude. A wrong conclusion is a MUST, even when a careful reading of the screen would get it right. Run it before and after the change, and record each question with each persona's answer in the PR. It came from an R5 who read Raid prep's date line, the day the roll call was added, as an old roll call, and concluded that no shields were recorded for the raid.

## Enforcement

- `lib/brand/tokens.css` is the only place a colour literal appears. In `app/` and `lib/brand/components/`, ESLint (`no-restricted-syntax` in `eslint.config.mjs`) fails on `#[0-9a-f]{3,6}` or `rgb(` in a string or template literal, test files excepted; `lib/brand/tokens.test.ts` does the same for the stylesheets there, comments removed. A comment or an issue number in a test name is never a hit (issue 592). The same test fails when this file holds a colour value (issue 1003): it names tokens and points to `tokens.css`.
- Fonts load from `next/font/google`; no other `@font-face`. The one exception is the Discord event picture, which reads the TTFs in `lib/brand/fonts/` (D58).
- Screenshots at 360 / 768 / 1024 / 1280 / 1440 in both modes for every page a session touches, attached to the PR (D122; was 360 / 390 / 1280).
- The `frontend-design` skill, when available, is opened with this file as the brief.
