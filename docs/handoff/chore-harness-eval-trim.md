# chore/harness-eval-trim: what the 2026-11-29 harness eval found, and what we applied

The owner ran `/ckl-maintainer:harness-eval` with all three tracks (A, B, C) and every optional doc type, and asked the orchestrator to judge each finding. Run: `2026-11-29-full`, on `dev` with the reuse rule (#1000). Judges were Opus 5.5 for all four seats. Both trap gates passed: in Track B every plant landed in its family, and in Track C Judge2 missed one plant, which is within the limit.

## Built
- `.claude/skills/hand-drawn-svg/SKILL.md`: steps 2, 3 and 6 no longer repeat DRAWING.md's frame sizes, line weights and critique checklist. They point to the DRAWING.md sections that step 1 already has the agent read. Everything else stays as it was: the build, preview and wire-in steps, `pnpm check` plus screenshots, "show the owner a new kind first", and "Rules that do not bend". Both Track C judges marked the file MIXED with this cut, and it follows the reuse rule (one source per fact).

## Decisions (every finding)

| Finding | Track / verdict | Applied? | Why |
|---|---|---|---|
| 9 "broken" cites | A | No | All 9 are false positives. `pnpm -s i18n:stamp` exists (the script misread `-s`). `lib/private`, `lib/repo`, `lib/sources` and `lib/queries` are folders, and `lib/env` and `lib/schedule` are `.ts` modules cited without the extension. `pnpm node` and `pnpm -v` are pnpm built-ins. |
| C015, the stack line in CLAUDE.md | B Ship | No | It is cheap to rediscover from `package.json` and `.nvmrc`, but the one line costs about 40 tokens and stops agents from reaching for npm or yarn or the wrong Node. It also names the gate commands. Not worth a change. |
| C007–C009, general engineering lines | B Hold (judges split) | No | These are the owner's working rules: no hard-coding, read before speaking, minimal edit tokens. Hold means no change. |
| S002 hand-drawn-svg | C Mixed | **Yes** | See Built. |
| S009 tlc-spec-lean `references/memory.md` | C Mixed | No | The skill is a copy of the shared `tlc-spec-lean` skill. Cutting its dormant lessons layer here would fork it from upstream for a few hundred tokens that only load when the skill runs. |
| S014 docs/DESIGN.md (about 110 KB) | C Mixed | No, follow-up | The judges would cut the YAML tokens and the component prose because they mirror `lib/brand/tokens.css` and `lib/brand/components/`. The cut is too big to make mechanically, and J1 didn't read the middle sections. Under the reuse rule the real question is which file is the source of the tokens. That needs its own issue and a design-persona check. |
| S016 docs/IMPLEMENTATION_PLAN.md, S017 docs/SESSION_PLAYBOOK.md | C Mixed | No, owner | CLAUDE.md forbids agents from editing these files. The judges found that the plan's banner ("read this whole file first…") and the playbook's §C copy of the standing rules contradict the current CLAUDE.md. CLAUDE.md already says it wins and that both files are historical. Whether to add a "historical" banner at the top of each is the owner's call. |
| S019 docs/handoff/00-prereqs.md | C Mixed | No | It is a dated handoff record. CLAUDE.md sends agents to it only for fixtures, config and env work. Trimming it would rewrite history for little gain. |
| S008, S013, S018 | C Hold (judges split) | No | Hold means no change. |
| Keep-core: CLAUDE.md, record-fixture, tlc-spec-lean, translate-copy, translator agent, tlc-spec-lean build/plan/verify refs, GLOSSARY.md | C Keep-core | No change | Both judges agree that these change behaviour. |

## Deviations
- None.

## Verified
- `pnpm check` on the commit.
- The run's reports (`04-correctness.md`, `07-agreement.md`, `10-usefulness-agreement.md`, `11-mixed-apply.md`) are in the orchestrator's scratchpad under `wt-reuse/.harness-eval/runs/2026-11-29-full/`. They are not committed.

## Open issues
- The inventory doesn't find CONTRIBUTING.md, REVIEW.md or `.claude/rules/*.md`, because CLAUDE.md names them without a path prefix the tool checks. The Track C judges read them for overlap anyway. This is a limit of the tool, not a harness defect.

## Next
- Follow-up issue: decide the single source of the design tokens (DESIGN.md front matter vs `lib/brand/tokens.css`), then trim DESIGN.md to the rules a new component must follow.
- Owner: whether to put a "historical; CLAUDE.md wins" banner at the top of docs/IMPLEMENTATION_PLAN.md and docs/SESSION_PLAYBOOK.md.

What was missing from the task prompt? Nothing.

https://github.com/daniro-san/LAPTracker/pull/1007
