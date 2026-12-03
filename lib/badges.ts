// The ten preset alliance emblems (D22, D182). Vercel's CDN keys a function's cached answer by deployment, so
// while only a route drew them, every release sent each badge back to a function for an upstream fetch and a
// redraw: 404 s of Active CPU in the week to 2026-12-03, the most of any route. Now `pnpm build` first runs
// scripts/badges.ts, which writes each badge, redrawn by the route's own pipeline, to public/img/badge/<id>.png
// (gitignored: the game's art is never committed). next.config.ts rewrites /img/badge/<id> onto the files that
// build made, so no function runs for them; an id whose file is missing is not rewritten and the route
// app/img/badge/[id] still draws it.
import { existsSync } from "node:fs";
import { join } from "node:path";

export const BADGE_IDS = { min: 101, max: 110 };

export const BADGE_CACHE = "public, max-age=31536000, s-maxage=31536000, immutable";

/** Twice the largest drawn badge (40 px beside the alliance page title). */
export const BADGE_PX = 80;

export const BADGE_ID_LIST = Array.from(
  { length: BADGE_IDS.max - BADGE_IDS.min + 1 },
  (_, i) => BADGE_IDS.min + i,
);

/** Where a badge's file is served from, under public/. */
export const badgeFile = (id: number | string) => `/img/badge/${id}.png`;

/**
 * The rewrite of /img/badge/<id> onto its file, for the ids whose file is in `root`/public now (the build's
 * own, made just before `next build`); null when there is none. Every other id stays on the route.
 */
export function badgeRewrite(root: string): { source: string; destination: string } | null {
  const built = BADGE_ID_LIST.filter((id) => existsSync(join(root, "public", badgeFile(id))));
  if (built.length === 0) return null;
  return { source: `/img/badge/:id(${built.join("|")})`, destination: badgeFile(":id") };
}
