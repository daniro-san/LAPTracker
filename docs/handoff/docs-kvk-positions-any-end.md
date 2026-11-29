# Any finished End makes a KvK's places public (D163 amendment 2026-11-28e)

## Built

- D163 amendment 2026-11-28e, and the matching wording in `CLAUDE.md` and `.claude/rules/private.md`. No code changes.

## Decisions

- The owner decided on 2026-11-28 that any End counts, scheduled or run early. The quote is in the amendment.
- Assumption: an End counts when it finished as `complete` or `partial`. A `failed` or `running` End does not count, because it is not a finished reading.

## Deviations

- None.

## Verified

- Docs only. Prettier passes on the changed files. CI runs the full check.

## Open issues

- Running the End from /admin by mistake during a KvK would publish places up to that reading, and they cannot be quickly unpublished (D143's cache). The PR that adds the public map should say so next to the /admin End button.

## Next

- Build the public map under D163 amendments 2026-11-28d and 2026-11-28e.

What was missing from the task prompt? Nothing.

PR: (added by the orchestrator)
