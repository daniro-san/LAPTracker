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
  - First full run (phone and wide): 110 passed, 11 skipped, 2 failed. Both failures were the new Back test: it went Back before the settings answer had fully arrived, so the privacy guard could not read it. The test then waited for the whole answer with the guard unchanged; the review round replaced that wait.
  - `desk-nav`, `board` and `desk-flows`, each test twice: 40 passed, 4 skipped.
  - Second full run, with `E2E_WEBKIT=1`: 115 passed, 12 skipped, 1 failed: the 403 in the review round's item 5, now fixed. Nothing failed in phone or wide.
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

### Review round (PR 948, 2026-11-28)

`origin/dev` was merged once, with no conflicts.

1. **Stacked sheets.** A `router.refresh()` replaces the current history entry's state and drops `lapSheet`. `remark()` in `sheet-close.ts` puts a missing or lower mark back before the next sheet opens, and before a sheet that closes any way but Back steps off its entry. It copies the state that is there, Next's included, and passes no URL. The second place is an addition to the review's fix: without it, a refresh while two sheets are open, then X and Forward, closed both sheets (unit test). Without the fix, 2 unit tests failed, and so did the browser tests for X, Escape, Back and "Stay signed in" in Chromium (phone and wide) and WebKit. Scripts outside the repo then ran 61 cases per engine:
   - Account with Your settings over it: no refresh, a refresh or language change under it, a refresh with both open, and a language change followed by one; closed by X, Escape, Back and a tap outside, each with and without Forward.
   - One sheet, refreshed, with and without a language change, closed the same four ways. "Stay signed in" and quick open and close, with and without a language change.
   - A member card with its editor over it, closed by X, Escape and Back, with no refresh, one under it and one with both open.
   - Result: 59 of 61 in each engine. Both failures are the Back, then Forward case under Open issues. Refreshes other than a language change were called through Next's own router (`window.next.router.refresh()`). Every modal sheet uses this code; the others were reviewed in the code and run only through the e2e suite. The other code that uses the mark or the history state was read: it keeps or reads the mark and never moves it.
2. **The selected choice.** A tap or Space on the selected language or theme now saves it. Tests cover mouse (wide), touch (phone and WebKit) and Space in both engines. In each, another tab picks French and dark; this tab saves English and Light again, and the other tab shows both after a reload. One refresh is counted for a language change and one for a tap or Space on the selected language. Theme writes were not counted; the theme causes no refresh. Both tests failed before the fix. Arrow keys and Firefox were not tested.
3. **Back test.** Not reproduced for certain. With no waits, 60 scripted runs (6 at a time) had no unreadable answer, and Members had been read before the second Back every time. What was shown: when the guards' read is made 1.5 s late, the settings and the Members answers are unreadable in 5 of 5 runs, also with a wait for `finished()` or `body()`. Waiting for the guards' own reads gave 0 unreadable in 10 runs with that delay and in 10 with a page slowed 6 times (the old wait also had 0 in 10 there). The test now waits with `guards.readAll()`, which the guards fixture gives to tests; the guards check as before.
   - Mixed run (`desk-account`, `desk-nav`, `board` and `public`, 10 times each, 3 workers, WebKit included, load 28 to 33 on 10 cores): 599 of 600 passed; the failure is under Open issues. The Back test passed 30 of 30 and all account tests 300 of 300. Alone, with 1 worker, the Back test passed 30 of 30.
   - Not counted: an earlier Chromium run with 8 workers, on a computer already at a load of about 40, before this fix. I stopped it at 456 passed, 107 failed, 8 interrupted and 125 not run. Many failures were 30 s timeouts, also in specs this branch does not change. 9 of the Back test's 10 failures were timeouts; the tenth could not read Members, and was running when I stopped the run.
4. **Missing tests, and the rule each one caught when broken on purpose.** All the changes were undone.
   - Officer's preview: passing the officer's name fails the preview test, in all three projects.
   - Unsaved text: making Sign out skip the question fails "Sign out asks first", in all three.
   - Theme: not writing the cookie fails the reload test, in all three.
   - Focus: removing the account button's `focus()` fails the header test in WebKit only. A first try with `blur()` failed everywhere, so it did not show the WebKit rule.
   - Also: saving on every click fails with 2 refreshes instead of 1. Each `remark()` call and `<` (changed to `!==`) has a unit test that fails without it.
   - Except for the focus and unsaved-text ones, the browser rules were broken in one build; each test failed at its own check.
   - The account tests moved from `desk-nav.spec.ts` to `desk-account.spec.ts`, so the WebKit project runs them.
5. **WebKit 403.** The undo request in `e2e/desk.spec.ts` sent `BASE_URL` (http) as `Origin`, and the WebKit project uses https, so the server refused it. It now sends the page's own origin, and the server's check is unchanged. The review showed that the test also fails on `dev`. It passes in the full run below.

Full e2e run with `E2E_WEBKIT=1`, on a build of the final code: 142 passed, 12 skipped, 0 failed. Before it, a run of `desk-account` and `desk` had 41 passed, 2 skipped and 2 failed: the guards could not read `/api/w/lnk/profile`, because the new Your settings test moved on too soon. It now waits with `answered`, which uses `guards.readAll()`. `pnpm vitest related --run` on this round's changed code and test files: 28 files, 111 tests passed. `pnpm check`: exit 0; 455 test files passed and 2 skipped; 2505 tests passed and 4 skipped. Both ran after the docs changes, except this line and two corrections to the first round's results.

Not tested in this round: a real iPhone or iPad, a screen reader, the swipe back, and Safari's limit on history changes.

## Open issues

- Not tested: a real iPhone or iPad (safe areas, the toolbar, the swipe back, iOS text size), VoiceOver or another screen reader, Android's text-size setting, and an installed desk. Playwright's WebKit is not an iPhone. Safe areas use the existing `AppShell` and `Sheet` rules, which were not tested with real insets.
- Not tried: the Discord icon, other accent colours, the changed Branding preview, unread counts above zero and a visible read status bar. Their code is unchanged except the icon's place in the header and the tag in the Branding preview.
- An independent persona panel and PostHog use of the header controls were not checked (DESIGN.md § Validation). The issue came from the #775 panel.
- One sheet case still goes wrong, in both engines: refresh while two sheets are open, close the top one with the browser's Back, then press Forward. Both sheets end up closed. Back has already left the closed sheet's entry, so its mark cannot be put back. Closing it with X, Escape or a tap outside is fixed.
- `e2e/public.spec.ts:367` (the server pulse), which this branch does not change, failed once in the 600-test mixed run: the guards could not read a public page's RSC answer (`/events/1/alliances/900404`). It passed 10 of 10 alone.
- The cause of the review's failed Back test is not proven. See "Review round".

## Next

- Follow-up: `MeLink` is given the whole dictionary, so officer words such as "Alliance settings" are in Me's page data (words only, no link to it). `MeLink` was given it before this change too. Give it only its own words.
- Follow-up (#946): compare dialog libraries, with the Back, then Forward case above. This PR changes no library.
- Follow-up: other e2e tests that leave a page early can use `guards.readAll()`, first `e2e/public.spec.ts:367`.
- Follow-up: a tap on the language the page already shows does not update this device's notification language (D148), which another tab may have changed. Before this PR the tap did not either.
- Follow-up: other sheets opened by a tap may not return the focus in Safari; check whether `Sheet` can handle it for all of them.
- Follow-ups visible before and after: on Home at 640 and 1280 px the key card's two links run together ("pageAlliance settings"); on Me at 1280 px "Feedback" covers part of "Send to your officers".
- After the release: take the new-alliance guide's screenshots of the header, Your settings and Alliance settings again, blurred. Add the change to the patch notes in the release's own PR.

What was missing from the task prompt? Whether "?" stays in the header, and whether an officer's preview of the board should have Sign out. I kept both as they were.

PR: (added by the orchestrator)
