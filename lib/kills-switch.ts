// The switch to D173's kills gained on the public pages (issue 929, PR D). Off: every page keeps today's figures,
// and nothing reads lib/queries/kills.ts for a page. Turn it on only in the release that docs/handoff/
// feat-929-kills-calculation.md § "D can be released only when all of this is true" allows: the production check
// (V2, `KILLS_CHECK_WINDOW` in lib/kills-check.ts) has passed and the report (scripts/kills-proof.sql) proves every
// End, and every page in docs/handoff/feat-931-live-event-pages.md § "PR D: what reads the new figures" is
// switched. D173 names no switch of its own; its `kills-gained-paused` flag is the pause after release.
export const D173_FIGURES_ON = false;
