# feat/1233-desk-onboarding

Part of #1233. In their first days, a second alliance's R4 asked five questions by DM. This change answers each one on screen.

## Built

- **Q5, where to start (Alliance settings).** The "On this page" index numbers the cards a new alliance sets up first: "1. Tracker key", "2. Features", "3. Discord". The numbers count only the cards the page shows, in the order of `START_HERE` in `app/(private)/_ui/settings-index.ts`. A line above the rows says: "Daily data comes in by itself. When you have time, go through the numbered cards; the key is optional and the rest can wait." With no key, the key row's state reads "Optional, not set" instead of "Not set".
- **Q1, what the key is for (key card and Home).**
  - The key card opens with two short paragraphs:
    - "Optional. Might, kills, members and events come in every day without a key."
    - "With your alliance's own key, the desk can also read by itself: {features}. They use only this key's calls."
  - `{features}` is built from `TRACKER_CALLS` (`app/(private)/_ui/key-features.ts`), so a feature added there is named here too.
  - With no key, Home's key card shows the same two paragraphs from one component, `KeyLead` (`app/(private)/_ui/TrackerKeyCard.tsx`). Its heading is now "Tracker key (optional)" instead of "Add your tracker key", so its lead leaves out the leading "Optional." (`key.optional`, said only on the settings card).
  - "Quota left: n" now reads "Calls left: n".
  - The no-key state line is now just "No key yet." The lead already says what waits for a key.
- **Q2, what runs once the key works.** Under a key that reads (the alliance's own or the site's), one line built from the Features switches:
  - "Reads by itself on this key: {on}. Off in Features: {off}.";
  - or, when none of them is on, "Nothing reads on this key yet. Turn on {features} in Features.";
  - then a "Features ›" link (44 px) on its own row.
- **Q3, "about 0 calls a day".** When no feature that is on spends a tracker call, the Features card no longer says "about 0 a day, of the 1,000…". It says "None of the features you turned on use tracker calls. Only {features} use them, from your tracker key." `{features}` lists the offered features that spend calls. When none of those is offered, it says "None of these features use tracker calls." The line comes from `estimateLine` in `key-features.ts`.
- **Q4, what screenshot import is for (Home's Screenshots card).**
  - The help line reads: "Turns game screenshots into data, so nobody types the numbers. You check each one before it is saved. For rankings, turn on My Alliance first."
  - A closed fold (the desk's `Fold`, 44 px summary), "What it reads, and if one fails", lists:
    - the rankings, named from `SAVED_KINDS`;
    - a Secret Ops report (its thefts go to Thefts);
    - a member's chat message with main squad might or AD Tech %.
  - The fold then says what to do when one doesn't read ("send it again, full screen, not cropped or zoomed. If it says "Not recognised", pick its type."), and that screenshots are not kept.
- The key card moved out of the settings page into `app/(private)/_ui/TrackerKeyCard.tsx`, because the page went over the 400-line lint limit.
- Translations into pt-BR, fr and ru came from the translate-copy skill's translators and were stamped. `key.card.none` was retired in every language.

## Decisions

- **Persona panel** (one subagent playing five personas, verdicts kept separate), on "before" shots of a fresh workspace:
  - (a) new R4, phone, Portuguese first language: Q2–Q4 answered by the proposal. Q1 and Q5 only if the key reads as optional everywhere.
  - (b) officer of the owner's alliance: wants no permanent clutter; chose the index option over a new block.
  - (c) product strategy: C5 and C2 matter most for activation. Turning a key feature on by default is the owner's call.
  - (d) UX designer: number the index rows and put the lead line inside the index; no new block, no show/hide logic.
  - (e) adversarial: one copy of the lead, feature names from the registry, rankings from the reader's kinds, replace the old help rather than add to it.
- Agreed set: C1 option B (numbered index, no new block), C2, C3 as one line, C4, and C5 replacing the old help.
- **Research** (brief web pass):
  - checklists of 3–5 verb-led steps;
  - one "what it unlocks" line beside a key, plus a "now running" line after saving;
  - "not set up" kept apart from "0 so far";
  - an importer that says what it reads and what to do on a failed read;
  - no tours or modal wizards.
- The order key → Features → Discord follows the panel. A key unlocks the three features in Features, and Discord carries the posts.
- No new analytics event: `ws_key_saved` exists. Whether a `ws_features_saved` event is needed is a follow-up.

## Deviations

- The review gate failed the first build twice over:
  - designer: the inline "Features" link stretched its line;
  - user persona: Home's "Add your tracker key" still read as required.
  - Fixed in the second commit, together with these should-fixes:
    - two-paragraph lead;
    - shorter no-key line;
    - reworded index line;
    - My Alliance kept visible;
    - fold title names failures;
    - simpler Features sentence.
- Round 2 passed both reviewers with no must-fix. Of the designer's two should-fixes:
  - Home's lead no longer repeats "Optional." under the "(optional)" heading. `key.optional` was split out of the four existing `key.lead` translations, with no new wording.
  - The "reversed" fold arrow was a capture artifact. The shared `Fold` shows ▾ closed and turns it 180° when open, with a transition, and the shot was taken mid-turn. The spec now waits before the open shot. The shared component is unchanged.
- Left as follow-ups: the two "nice to have" items, moving Home's "To get a key" paragraph so the next card shows at 360, the bottom nav wrapping in Russian, saying where "My Alliance" is in the game, and "Calls left" showing twice on the key card (the headroom card already shows what is left; that duplication existed before this change).

## Verified

- Tests, one per behaviour: `settings-index.test.ts` (numbering), `key-features.test.ts` (the line under a working key; the Features line with no calls), `KeyCard.test.ts` (Home's lead), `SendCard.test.ts` (the Screenshots help and fold).
- Each test was proven with a deliberate break that made it fail, then restored and checked by hash (`wt/_notes/1233-breaks.log`). The KeyCard break was redone on the final code.
- Shots before and after at 360 and 1280, light and dark, of a fresh workspace (no key; the owner allows the three key features, none on) and of the same workspace after a key is saved, plus Russian at 360. They are in `wt/_shots/onb1233/` (round 1 in `r1/`, side-by-sides in `sbs/`).
- `vitest related` and `pnpm check` exit codes are in the report.

## Open issues

- Home's Screenshots card shows whether or not "Read from a screenshot" (`ocr`) is on. The read route refuses when it is off. This was already the case before this change.
- The fold says a Secret Ops report's thefts go to Thefts even when the Thefts tab is off.

## Next

- The owner decides whether "Squads from the tracker" turns on by default once a key first works (it spends calls).
- Show "off" instead of 0 in "Today's calls on this key" for features that are off. Show the calls left once on the key card.
- Use one name for the screenshot feature across Home ("Send screenshots"), Features ("Read from a screenshot") and Discord ("Send to LAPTracker").
- Add the Discord path (Apps → Send to LAPTracker) to the Screenshots fold.
- Explain "ST" in the Raid Shield lines.
- Add `ws_features_saved` (count of key features on) only if no current event records it. Measure the time from `ws_key_saved` to the first key feature turned on, and screenshot drafts saved by a second alliance in its first 7 days.
- At 1280, Home's key card runs "Open the tracker's API page" and "Alliance settings" together on one line (this was already the case).
- After release, retake the guide and guest-PDF shots of Alliance settings and Home.

What was missing from the task prompt? That a new alliance's three key features start off even after the key works (`allianceDefaultOn`). That explains the R4's question 2 and the "0 calls" line. Also that `vitest related` in zsh needs the file list split (`xargs`), or it matches nothing and exits 0.

Docs corrected (Docs stay true): dated amendments to D124 and D134 ("Quota left" is now "Calls left"; the key card's first-day words; the Features line with no calls).

PR: (added by the orchestrator)
