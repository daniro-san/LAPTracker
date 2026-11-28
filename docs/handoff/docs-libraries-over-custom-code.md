# Prefer maintained libraries to custom code (D172)

## Built

- D172, its row in the decisions index, and amendments to D7, D68 and D158.
- Matching rules in `CLAUDE.md` (dependencies and charts), `CONTRIBUTING.md` (one-way doors), `REVIEW.md` (a dependency check) and `docs/DESIGN.md` (its old chart ban and HTML-only labels). Library charts share one theme and follow DESIGN.md. No code changes.

## Decisions

- **Owner, 2026-11-28:** every piece of research can consider any library, canvas and chart libraries included. Use a maintained library when it makes the work easier, the code simpler or faster, and the project easier for agents to maintain. The whole app may be checked for code to replace. The quotes are in D172.
- **Owner, 2026-11-28:** charts don't always need to be made by hand, and the owner would like them customised to match the app. The orchestrator added the rules on documented options and a shared theme for library charts (D172 point 5).
- **Orchestrator:** the checks before adopting a library, the comparison with the current code, the chart rules that stay, no mass rewrite, and the limits of the standing approval.

## Deviations

- D171 is used by #939, which has not merged yet. This decision is D172, so the index has a gap until #939 merges.

- Plan §12.4's preference for the platform and its 'why the platform wasn't enough' test are replaced by D172. Its other supply-chain rules stay. The plan was not edited.

## Verified

- Docs only. Prettier was run on the changed files. CI runs the full check.

## Open issues

- `docs/DESIGN.md` describes the current charts as hand-built. Those descriptions stay true until a chart is replaced, and then the PR that replaces it updates them.

- Canvas recording is not turned off in `lib/analytics/posthog.ts`, so the PostHog project setting decides. D172 point 7 requires the change before the first visible canvas or WebGL visual.

## Next

- Do the inventory of custom code that could be replaced. Each approved replacement gets its own issue and PR.

What was missing from the task prompt? Nothing.

PR: (added by the orchestrator)
