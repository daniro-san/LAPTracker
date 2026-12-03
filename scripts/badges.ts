// Before `next build` (package.json "build", D182): the ten preset badges, fetched from the tracker site with one
// plain GET each (a static file, no API quota) and redrawn at 80 × 80 by the route's own pipeline
// (app/img/badge.ts), into public/img/badge/<id>.png. The folder is gitignored: the game's art is made per build,
// never committed. A badge that cannot be fetched is skipped with one line, and the build goes on: its address
// stays on the route (lib/badges.ts `badgeRewrite`), which draws it on request as before.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import { drawBadge } from "@/app/img/badge";
import { BADGE_ID_LIST, badgeFile } from "@/lib/badges";
import { envSchema } from "@/lib/env";

/**
 * Writes each badge under `root`/public and says which it wrote; never throws for a badge that fails. With no
 * usable site address (`null`) it fetches nothing, but still removes every file an earlier build left.
 */
export async function buildBadges(
  root: string,
  siteBaseUrl: string | null,
  doFetch: typeof fetch,
): Promise<{ written: number[]; skipped: number[] }> {
  const written: number[] = [];
  const skipped: number[] = [];
  for (const id of BADGE_ID_LIST) {
    const file = join(root, "public", badgeFile(id));
    // A file from an earlier build must not stand in for one this build could not make.
    rmSync(file, { force: true });
    const badge =
      siteBaseUrl === null ? null : await drawBadge(id, siteBaseUrl, doFetch).catch(() => null);
    if (!badge || !("body" in badge)) {
      skipped.push(id);
      continue;
    }
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, badge.body);
    written.push(id);
  }
  return { written, skipped };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const site = envSchema.shape.LAP_SITE_BASE_URL.safeParse(process.env.LAP_SITE_BASE_URL);
  buildBadges(process.cwd(), site.success ? site.data : null, fetch).then(
    ({ written, skipped }) =>
      console.log(
        `badges: ${written.length} written${skipped.length ? `; served by the route: ${skipped.join(", ")}` : ""}`,
      ),
    (error: unknown) =>
      console.log(
        `badges: none written (${error instanceof Error ? error.name : "error"}); served by the route`,
      ),
  );
}
