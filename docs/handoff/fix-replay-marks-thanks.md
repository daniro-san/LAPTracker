# fix-replay-marks-thanks — replay records the thanks lists as empty boxes

## Built
- `ph-no-capture` is now on:
  - Home → Members this week: the list of reasons and names (`HomeMembers.tsx`);
  - Members → Thanks: the progress list (`MembersThanks.tsx`);
  - Share the thanks, choosing people (`ShareThanksPick.tsx`), wherever it is used (Members, Home, Insights): the people with their reasons, and the results of the search to add someone. The results are now their own component, `Matches`, so a test can render them;
  - Insights → Quiet contributors (`InsightsEffort.tsx`): the title, the explanation and the names, in one new `<div>`, because the title and the explanation say why people are listed. Share the thanks stays outside.
- `e2e/replay-lists.spec.ts` loads the installed posthog-js recorder (`posthog-js/dist/posthog-recorder`) in a browser. `replay-lists.test-helpers.ts` renders the app's components with invented names. The spec runs it with tsx, because Playwright compiles JSX its own way and only `app/(private)` imports `lib/private` (D71).

## Decisions
- **What each mark does** (the installed posthog-js 1.450.1 and `lib/analytics/posthog.ts`). Under the layout's `ph-mask`, each character that isn't a space becomes `*`, attributes except styling and sizes are emptied, and images and form fields are blocked. The names were not readable, but their length, order and group were still recorded. `ph-no-capture` leaves one empty box. **Its size is still recorded, so it can suggest how long a list is.**
- **The search results to add someone are included.** They follow the Members order, which puts members with a Check-in reason first. Some of those reasons come from private fields.
- **This goes further than the #549 handoff**, which checked the Quiet contributors and found "no leak" ("names only, in name order"). The coordinator asked for the mark, because the group itself comes from each member's quests and donations.
- **No analytics event changes.** `ws_thanks_started` is on the Share button, outside the marks, and the other thanks events are sent in later steps. All are sent by `track()`, which doesn't read the class. In the bundle the app ships, autocapture and rage clicks do read it. On `/w`, `url_ignorelist` stops both before they are sent.
- D77 still sets the replay rules for `/w`, and D115 keeps them. No decision changes.

## Deviations
- The recorder test renders components instead of opening pages. The e2e seed has no quiet contributor, and steady-effort thanks need at least 5 days of data in the week, so some weekdays would have none. It uses the text, input-mask and block-class options that decide these lists, not the whole app setup. It does not use the app's attribute mask, its extra selector for blocking images and fields, or the code that starts a recording.

## Verified
- The recorder test: 10 of 10 passed in Chromium with no server. Each of the 5 lists is recorded twice: on the page from the start, and added later. The same list without its mark must show every name and reason as stars, so the test can see what it looks for. With the mark, none of them is recorded, and each marked element has no children. Where there is a Share button, it is still recorded.
- 6 deliberate breaks: each of the 5 marks removed, and the Quiet contributors mark moved to the list only, without its title. Each failed both tests for its list. Removing the search results' mark also failed the people list's tests, because that sheet has both lists. Every file was restored with its hash checked.
- Old code (`f54cf68e`) and new code, with the same invented data and the app's built styles and fonts, for 4 lists at 360, 640 and 1280 px, light and dark: 24 of 24 had the same pixels, text, screen reader structure (Playwright's aria snapshot), positions of buttons, fields, links, headings and list items, and number of focusable controls. The search results are not in this comparison, because the old code had no component for them. Their markup is the same except for the mark. It was static HTML, so it did not test keyboard focus on the real pages.
- `pnpm vitest related` on the 4 changed components: 13 of 13 passed, in 4 files. `tsc --noEmit`: no errors. The full `pnpm check` and e2e suite are reported with the PR, for its final commit.
- Not done: a recording in the running app, a real PostHog project, Safari or a screen reader.

## Open issues
Other names beside private values. Nobody has decided whether these are safe. For all of them, the text is under `ph-mask` (stars; word lengths, number of lines, order and layout are still recorded), unless noted. #549 covers per-member `daily_tech`, `daily_honor` or `active` values and orders, plus the status lines its handoff lists. D115 doesn't change `/w` replay masking.

1. **Former members** (`FormerMembers.tsx`, the rows and the sheet): name, last seen day, might, kills, an Alliance Duel line, why they left and a summary of their facts. The Duel line comes from saved Alliance Duel points, not a #549 field. On the member card, weekly Duel points are marked; here they are not.
2. **Raid prep and roll calls** (`RaidPrepRow.tsx`, `RollCallMarks.tsx`): name and its Shield, wall or roll-call mark. Some Raid prep marks can come from the tracker, and people who are away have their away text. Not a #549 field. The member card's Raid Shield section is marked.
3. **Elixir team, picked members** (`TeamPicker.tsx`): name, group title, and a line that can say day or night, that they were active this week, and their squad might. "Active this week" comes from `active`. #549's handoff says "The 'picked' group is not blocked"; the open groups are.
4. **Follow-up** (`FollowUpList.tsx`, `FollowUpSheet.tsx`): the name, rank and titles such as "Worth a hello" or "Needs help" are not marked. The reasons, shared lines, the sheet's "Why" and its notes are. Where a member came from, in the sheet, is not marked. Which group a name is in can depend on private reasons.
5. **The members' board thank-you** (`BoardThanks.tsx`): the text officers chose to share, which can have names and their reasons, and who shared it. If the reader is named, their name is there too.
6. **Members → Thanks, the other group titles** (`MembersThanks.tsx`): the names are marked, but each group's title and reason are outside the mark.
7. **The Members list and member sheet** (`MemberListRow.tsx`, `MembersList.tsx`, `MemberSheet.tsx`): rank and name, beside values that are marked. The list can start with the members to check in with, so the order can depend on their reasons.

**What was searched.** In `app/(private)`, `lib/private` and `lib/brand`, outside tests: all 95 `translate="no"` matches in 48 files, each read with its surrounding code. Then, in `app/(private)` TSX files, one pattern for JSX expressions with `name`, `names`, `player`, `victim`, `attacker`, `who`, `by`, `author`, `officer`, `discordName` or `displayName`. It leaves out comments, imports, `translate="no"` lines, and lines with `aria-`, `key=`, `className=`, `href=`, `onC`, a `name=` or a declaration. All of its results were read. **This is not a proof that the list is complete:** it can miss a name passed under another word, one split across lines, one built in `lib/` and shown as a sentence, one in an excluded line, or an order that depends on private data where the code doesn't name it.

**Other names found, beside no private member field in the code read:** officers and who is on the desk; Discord names in links and join requests (`MemberLinks.tsx`, `/requests`); thefts' attackers and victims; caravan and garrison places, and the search for someone to add to them; KvK plan roles (marked), the import and screenshot reviews; pending members, whose facts are separate; notices and their reviewers; the recruit check; names on a member's own pages; hero names. The other pickers: roll-call rows are in name order, the thefts picker uses the roster's stored order, and the pickers in `select` fields are blocked. The order of the caravan and garrison pickers, and of some pickers for new members, was not fully traced.

## Next
- The coordinator opens a follow-up issue for the places above.
- Analytics: no change.

What was missing from the task prompt? Nothing.

PR: (added by the orchestrator)
