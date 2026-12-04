## D183 — The public KvK summary is the event page's results row: it links the KvK matchup and the mud; no summary page, no summary sentence, no result (2026-12-03, persona panel for the orchestrator, issue #977; amends D171)

Why: issue #977 asked whether a public post-KvK summary should exist, what it holds and where it lives. It must answer on a 360 px phone, in a few seconds: how did it go and what is not known, what changed and when, and where to see more. The officers' debrief (#872) cannot be copied: its roll call, thanks, recovery and map are for officers (D75, D163).

**What already answered it.** The event page (`/` and `/events/[id]`) already has, near its top:

- the head line "KvK · Attack on server 324" (D174);
- the note on windows with no reading (what is not known);
- the results row (D171): Kills by time, Biggest changes, War turnout, Kill share, Server pulse.

Two KvK sections were not linked. The KvK matchup (D152) sits under the whole ledger on a phone, many screens down. Fighting in the mud (D163 amendment 2026-11-29c, `kvk-mud` flag) was not linked either. "Who did we fight?" is the first question after a KvK.

**The panel.** One agent played five personas on a written brief of the page: a war lead, a member of an alliance that did badly, a recruiter, a product strategist, and an adversarial reviewer for privacy and fairness. It weighed four directions:

- A. No change.
- B. Add the two KvK sections to the results row.
- C. One sentence above the row ("our top 14 gained +X kills, theirs +Y").
- D. A separate `/events/[id]/summary` page.

**Decision: B, the smallest.**

1. The results row links "KvK matchup" and "Mud fights", first, in the page's own order, then the D171 links in their order. Each link shows only when its section is on the page. The page computes one condition and passes it to both, so a link never shows without its section: the matchup's data (its own `kvk-matchup` flag and a Start reading), and `loadKvkMud` for the mud (KvK day, `kvk-mud` on, its shared cache entry). No new read: the mud's data is read once per view, as before, and handed to the section.
2. The labels: "KvK matchup" is the section's own title (`kvk.title`), so no new string. "Fighting in the mud" is four words, so the link says "Mud fights" (`ledger.resultsMud`, 17 languages): an activity, not a judgement. "Stuck" read as blame, and "In mud" dropped the "fighting outside" half.
3. **No result.** "Won" and "lost" on /admin do not say whether they mean the week's score or the battle, so no public page shows or guesses one. The link says "matchup", never "result".
4. **No new feature flag.** Each link follows its section, and the section already has its flag. A second flag could show a link with nothing behind it.
5. **Not built:**
   - C repeats the matchup's figures in a second place and reads as a result (adversarial reviewer, losing-alliance member).
   - D adds a second address for the same figures and splits the link preview (product strategist).
   - No change to the link preview or the event picture.
   - No "KvK summary" name: D171 already rejected it, because the links lead to details.
   - No map link: the public finished-KvK map does not exist yet.
6. Both headings keep clear of the sticky header (`scroll-mt-header`), as the other linked headings do.

**Follow-ups.**

- When the public finished-KvK map ships (#928, D163), add its link to this row, after the End only.
- A public result needs its own decision, once its meaning is defined.
- After the 2026-12-12 check turns `kvk-mud` on, re-test "Mud fights" with a member of an alliance that did badly.
