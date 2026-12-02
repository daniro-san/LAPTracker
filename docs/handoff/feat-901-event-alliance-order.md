# feat/901-event-alliance-order (issue #901)

## Built
- `/events/[id]/alliances/[unionId]` order: head (title, window, results row, legend, names, summary band) → Biggest changes → Members → Across events → Standing over time → Leadership.
- The statement card ("Statement and joining" / "Joining") is no longer on this page. It stays on `/alliances/[unionId]`, which the head links ("Alliance page →"). `loadAlliance` no longer reads the statement, so a cold read makes one query fewer.
- Leadership is folded: a `<details>` whose 44 px summary holds the "Leadership" title and ▾. It is closed by default and sits at the foot of the page.
- Empty sections are hidden. "Standing over time" renders nothing while there are too few daily reads (`AllianceStanding`). "Across events" renders nothing with no event to list (`AcrossEvents`).
- Biggest changes on this page leaves out the member's alliance tag (`ownMemberScope` → `memberScope(…, tagged = false)`). Every member in that list is in the alliance after the event, so the tag repeated the title. Names in Biggest changes read as a `text-link`, and the whole row stays the link target. This styling is in the shared `Movers` row, so the event page's Biggest changes shows it too.
- Tests: `app/_ui/Leadership.test.ts` (folded), `AcrossEvents.test.ts` (hidden when empty), `event-gains-members.test.ts` (the own list drops `[T1]`; existing assertion updated), and the e2e test in `e2e/public.spec.ts` (section order, no statement, no empty Standing, no tag in Biggest changes).

## Decisions
- "Move to the alliance page, or collapse": the statement already shows on the alliance page, so it was removed here. Leadership was folded, not moved. Moving it would add a leadership read to `/alliances/[unionId]`.
- "The top-5 names become links": the rows were already links, but the names did not look like links. The name now carries the `text-link` look (DESIGN.md `text-link`: "the one look for every link that is words").
- Standing over time (when it has data) and Leadership come after Across events, so the issue's four-part order is unbroken.

## Deviations
- None from the issue. The `text-link` name style also reaches the event page's Biggest changes, because the component is shared.

## Verified
- `pnpm vitest related --run <changed files>`: exit 0, 35 files and 301 tests passed.
- Deliberate breaks, one per rule. Each was restored, and `git diff` was clean afterwards:
  - Leadership `open` → Leadership test failed.
  - AcrossEvents never null → AcrossEvents test failed.
  - Tag kept → the D173 own-list test failed.
  - Empty Standing shown → the e2e #901 test failed.
- `e2e/public.spec.ts` on phone and wide: exit 0, 40 passed (36 public tests and 4 temporary shot runs).
- `pnpm check`: exit 0.
- Shots (360 and 1280, light and dark; before, after, and Leadership folded and opened): `/Users/danilordasilva/orca/workspaces/LAPTracker/wt/_shots/901/`. No sideways scroll at either width.
- Persona review (war lead on a phone, recruiter, adversarial): pass with follow-ups, no must-fix items.

## Open issues
- Folded Leadership reads as a heading with a small ▾ and is easy to miss (review "should fix"). It is 44 px tall (`min-h-11`).
- The heading sits inside the `<summary>`. This is valid HTML, but no screen reader check was run.
- Biggest changes shows more than 5 rows when places tie (all 10 seeded members tie at place 1). This is existing behaviour.

## Next
- Follow-up: show Leadership on `/alliances/[unionId]` (one read through lib/queries and the public cache), then drop it from the event alliance page.
- Follow-up: give the folded Leadership summary a button look, if the owner wants it more visible.

What was missing from the task prompt? Whether Leadership should move to `/alliances/[unionId]` (a new read) or fold on this page; folding was chosen.

Docs corrected (Docs stay true): DESIGN.md `alliance-statement`, `leadership` and `movers`; D128 gained a dated amendment.

PR: (added by the orchestrator)
