// The switch to D173's kills gained on the public pages (issue 929). On since the release that met
// docs/handoff/feat-929-kills-calculation.md § "D can be released only when all of this is true" (the D173
// amendment of 2026-12-01 records the production check). Off, every page would keep the stored totals' change,
// and nothing would read lib/queries/kills.ts for a page.
export const D173_FIGURES_ON = true;

/**
 * D173 point 8's code setting: true pauses every kills gain whatever PostHog answers, for an outage. The
 * `kills-gained-paused` flag (lib/flags.ts `killsGainsPaused`) pauses them with no deploy. Paused, every event
 * gain and what is built on it shows as unknown; Total kills and might stay.
 */
export const KILLS_GAINS_PAUSED = false;
