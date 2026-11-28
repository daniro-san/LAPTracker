# feat/907-desk-header: one-row header and account sheet (issue 907)

## Built

- The desk and the members' board (board and Me) share a one-row header: the workspace's icon, the desk's or board's name, the alliance's tag, "?" (desk only) and an account button (a person, the name from 640 px, and the open language's code).
- The account sheet (`AccountSheet.tsx`) has who is signed in, the alliance in full, Language, Theme, then on the desk Your settings and Alliance settings, and last Sign out. The chosen language and theme are checked radios.
- Officer rows are children that only the desk's server frame passes. `boardFrame` (`BoardAccount.tsx`) passes none, to members and to officers previewing the board, and the sheet gets only the words in `account-words.ts`. `/w/[slug]/settings` still checks `requireWorkspace` first and sends a member to the board.
- The tabs, the counts on them, the read status bar, the accent colour, the language cookie and the default language work as before. The public header is unchanged.
- Words in EN, PT-BR and FR: "Account", plus the first-use cards, the name help and the desk language card, which described the old header.

| Header height (normal text size) | Before | After |
| --- | --- | --- |
| Desk, 360 px (EN, PT, FR) | 213 px | 60 px |
| Desk, 640, 768 and 1280 px | 121 px | 60 px |
| Board and Me, 360 to 1280 px (board also in PT and FR at 360 px) | 121 px | 60 px |
| Officer's preview of the board (EN), 360 to 1280 px | 114 px | 60 px |

Heights were measured in Chromium.

## Decisions

- `Sheet`, not `MoreMenu`. `MoreMenu` closes on a choice, stays open on a tap outside, does not take the focus, and DESIGN.md says it is never for navigation.
- Dated amendments: D87 (Your settings and the theme), D105 (the board's header), D124 (the settings link), D167 (the icon on the board, the tag in the preview) and D168 (where a person switches language). DESIGN.md has new "Workspace header" and "Account sheet" entries.
- Assumption: "?" stays in the desk's header, because the issue does not list it among the items that move. "Previewing as a member" stays in the header, after the tag.
- Your settings opens over the account sheet and no longer has the theme. Pages with no account (sign-in, invite) keep EN · PT · FR.
- Sign out takes two taps, is last and is 24 px from the row above. It still asks first when the page has unsaved text. There is no new question when nothing is unsaved.
- Alliance settings replaces the sheet's history entry. With a plain link, the second Back did nothing.
- Safari does not focus a tapped button, so the account button and the Your settings row take the focus before their sheets open.
- Analytics plan: no change. `ws_language_switched` fires when the language changes, as before. No event was added.
- Cost: the board and Me now read the branding once more per request, as the desk's frame already does.

## Deviations

- Members can now choose a theme on the board, which had no theme control.
- At 360 px the name is in the sheet, not in the header. The alliance's full name is in the sheet at every width. Both were in the header before.
- Your settings takes two taps instead of one.

## Verified

- `pnpm vitest related --run <changed files>`: 126 files, 723 tests passed. This covered the app and dictionary files and `e2e/fixtures/test.ts`, not the Playwright specs.
- `pnpm check`: exit 0; 451 test files passed and 2 skipped; 2479 tests passed and 4 skipped. No test timed out.
- `BoardAccount.test.ts` checks that the board's sheet is sent no officer rows or words, for a member and for an officer's preview. The new e2e tests cover what a member sees on the board and Me (and that `/settings` sends them to the board), the header's height, focus and language, and Back from Alliance settings. The sign-out flow and `deskFrame` are updated.
- End-to-end:
  - First full run (phone and wide): 110 passed, 11 skipped, 2 failed. Both failures were the new Back test: it went Back before the settings answer had fully arrived, so the privacy guard could not read it. The test now waits for the whole answer; the guard is unchanged.
  - `desk-nav`, `board` and `desk-flows`, each test twice: 40 passed, 4 skipped.
  - Second full run, with `E2E_WEBKIT=1`: 115 passed, 12 skipped, 1 failed. The failure is under Open issues. Nothing failed in phone or wide.
- Production build, local Postgres and invented seed, through `playwright` scripts outside the repo, in Chromium and in Playwright's WebKit:
  - The focus goes to the sheet's title and returns to the account button after Escape, a tap outside, Back and Close. WebKit failed this until the focus fix.
  - Every link, button and radio row measured in the header and the officer's sheet at 360 px is at least 44 px.
  - Language and theme are kept after a reload. Your settings, the unsaved-text question (with a test marker added to the page) and Sign out work.
- Text size and long names, at 360 px unless stated:
  - Root font size 200%: the header is 184 px and does not overflow. The Members page is 50 px too wide at that size; I did not find the cause or measure it before the change.
  - Every font size in the header doubled by a script: the header is 147 px in EN and 197 px in FR, with no overflow. The theme options now stack; before that fix their words broke between letters.
  - A 40-letter tag wraps: 126 px, no overflow. FR at 320 px: 82 px, no overflow. A long alliance name in the sheet was not tried.
- Without JavaScript:
  - Language, theme and Sign out do not work. From the old code they did not work before either; the old build was not run without JavaScript.
  - Alliance settings was a plain link. It is still a link in the desk's header, through `noscript`, and the header is then taller. Its address was checked, not a click on it.
  - The sheet does not open, so the name (below 640 px) and the alliance's full name are not shown. The header used to show both.
- Screenshots before and after: Home, Members, Insights, the board, Me and the officer's preview at 360, 640, 768 and 1280 px, light and dark; Home and the board in PT and FR at 360 px, light. The open sheet, after only: officer, member and preview at every width, light and dark, and officer and member in PT and FR. I looked at all of them on contact sheets, where 640 px and wider are scaled down. After the last two layout fixes (the dot between the name and the language code, and the theme options) I took the "after" set again and looked again at the open sheets in light at 360 px and in dark from 640 px, and at the text-size captures, not at the rest.

First-glance test, on the first screen at 360 × 780. One agent answered for every persona and already knew the design, so this is a self-review, not an independent panel. No persona reached a wrong conclusion.

| Persona | "Where do you change the language?" before / after | "Where do you sign out?" before / after |
| --- | --- | --- |
| R5, 50s, native English reader | EN · PT · FR / "EN" at the top right | "Sign out" / the person at the top right |
| R4, 20s, reads English as a second language | EN · PT · FR / "EN" beside the person | "Sign out" / the person |
| Officer who reads French | "FR" underlined / "FR" beside the person | "Se déconnecter" / the person |
| Member who reads Portuguese | "PT" underlined / "PT" beside the person | "Sair" / the person |
| Product strategy | EN · PT · FR / the language code | "Sign out" / the person; less direct, because the words are one tap away |

## Open issues

- Not tested: a real iPhone or iPad (safe areas, the toolbar, the swipe back, iOS text size), VoiceOver or another screen reader, Android's text-size setting, and an installed desk. Playwright's WebKit is not an iPhone. Safe areas use the existing `AppShell` and `Sheet` rules, which were not tested with real insets.
- Not tried: the Discord icon, other accent colours, the changed Branding preview, unread counts above zero and a visible read status bar. Their code is unchanged except the icon's place in the header and the tag in the Branding preview.
- An independent persona panel and PostHog use of the header controls were not checked (DESIGN.md § Validation). The issue came from the #775 panel.
- `e2e/desk.spec.ts:162` fails in the `iphone` project: 403 instead of 200 at its undo request (line 299). It failed the same way alone. The request sends `Origin: BASE_URL` (http) while that project uses the https address, which explains the 403. This branch does not change the spec, the e2e server files or the API; it was not run on `origin/dev`. I also ran it four times at once, and all four failed on another assertion; those copies share one member, so that run does not count.

## Next

- Follow-up: send the project's own address as `Origin` in `e2e/desk.spec.ts`'s undo request.
- Follow-up: `MeLink` is given the whole dictionary, so officer words such as "Alliance settings" are in Me's page data (words only, no link to it). `MeLink` was given it before this change too. Give it only its own words.
- Follow-up: other sheets opened by a tap may not return the focus in Safari; check whether `Sheet` can handle it for all of them.
- Follow-ups visible before and after: on Home at 640 and 1280 px the key card's two links run together ("pageAlliance settings"); on Me at 1280 px "Feedback" covers part of "Send to your officers".
- After the release: take the new-alliance guide's screenshots of the header, Your settings and Alliance settings again, blurred. Add the change to the patch notes in the release's own PR.

What was missing from the task prompt? Whether "?" stays in the header, and whether an officer's preview of the board should have Sign out. I kept both as they were.

PR: (added by the orchestrator)
