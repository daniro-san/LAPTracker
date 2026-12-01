## D169 — Conversational answers: lookup commands first, then a model that only picks a read-only tool (2026-11-28, owner)

Why: players ask lookup questions in Discord that the owner answers by querying the database. Examples: who had how many kills, kills between 12:00 and 14:00 only, why a member gained kills while offline, why a player has so many kills every week. A spike on 2026-11-28 compared options. The owner accepted its recommendations on 2026-11-28 ("concordo com as recomendações de AÍ pode seguir"). The spike's cost figures and provider prices are kept out of the public repo.

**Phase 0: lookup commands, no model (issue 922).** Players can run `/kills event from to [alliance]` and `/player name [event]` in a workspace's Discord, each with autocomplete. Answers come from `lib/queries` reads and are rendered from templates in EN, PT-BR and FR. Each answer links to the page that shows the same numbers. Answers are ephemeral and have a "Post to channel" button. Each command sits behind its own D126 switch. Phase 0 is free for every workspace.

**Phase 1: `/ask` with a model that only routes.** The model receives the question (fenced as untrusted text, as in D81 and D101) and a short list of typed, read-only tools over `lib/queries`. It returns one tool call. Code validates the arguments with zod, runs the tool and renders the answer from a template. Numbers and names never pass through the model. If a model phrases a sentence, it sees placeholders only, and code rejects any digit or placeholder it did not issue. Text-to-SQL is not used.

**Privacy.** No public tool returns a field that CLAUDE.md keeps off public pages. A desk tool may read private fields for its own workspace, but its result goes only to the template, never to the model. The CLAUDE.md rule that private fields never go to AI requests stands unchanged. Logs hold codes and counts and the tool name, never the question text.

**Provider.** Groq only, the provider D81 already approved, on its free tier first. Before usage grows, a comparison on 30 real questions decides whether a second provider is worth adding. Adding one is a new decision, because a new processor would see the question text.

**Who may ask, and limits.** At first, only officers, and only in servers linked to a workspace. Members follow after 2 to 4 weeks of use data. There are no global commands for servers without a workspace. Limits apply per person, per workspace (a D126 switch with a daily cap), and for the whole app per day and per month, plus the provider's own hard spend limit. When a limit is hit, the answer points to the phase 0 commands.

**Plans.** Phase 0 is free for everyone. `/ask` has a low limit on the free plan and a higher one on the paid plan. `/ask` inside the desk, about the alliance's own data, is a paid feature. Prices stay out of the repo.

**Not now.** A public "Ask" box on pages waits for phase 1 data. Phrase mode on desk results is not done (see Privacy).

**Amendment 2026-12-01 (orchestrator, issue #929):** D173 is on from the release that set `D173_FIGURES_ON` (lib/kills-switch.ts). Wherever this decision counts kills gained in an event (a kills change, a fall counted as none, an unknown counted as 0, a total across windows), D173 now decides; see its amendment of 2026-12-01.
