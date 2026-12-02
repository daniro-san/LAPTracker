// D71's fence, the test half: the roster fields kept for the workspace are read only where D71 allows.
// The snake_case names are matched as a property, a key or a string. x, y and active are matched only as
// string literals ("x", `raw["active"]`, a key list): as `.x` or `active:` they are everyday drawing,
// date and CSS code, so a textual scan cannot tell them from a roster read.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../..");
const NAMED = ["online", "last_online_at", "joined_at", "daily_honor", "daily_tech"];
const SHORT = ["x", "y", "active"];

/** lib/repo (storage), lib/private (the workspace), the collector and raw_json trimming, and the list. */
const ALLOWED = [
  /^lib\/repo\//,
  /^lib\/private\//,
  /^lib\/collector[\w-]*\.ts$/,
  /^lib\/raw-json\.ts$/,
  /^lib\/queries\/blocked-keys\.ts$/,
  // The public alliance page reads daily_honor, daily_tech and active per member (D76 amendment 2026-11-28).
  /^lib\/queries\/alliance-page\.ts$/,
  // The fixture neutraliser names the keys only to overwrite them before a body is written (D76).
  /^scripts\/neutralise-fixture\.ts$/,
];

function sources(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const path = `${dir}/${e.name}`;
    if (e.isDirectory()) return sources(path);
    return /\.(ts|tsx|mjs)$/.test(e.name) && !/\.test(-helpers)?\.ts$/.test(e.name) ? [path] : [];
  });
}

const named = (key: string) => new RegExp(`(\\.${key}\\b|\\b${key}\\s*:|["'\`]${key}["'\`])`);
const literal = (key: string) => new RegExp(`["'\`]${key}["'\`]`);

describe("roster fields kept for the workspace (D71)", () => {
  it("are read only in lib/repo, lib/private, the collector and raw_json trimming", () => {
    const files = ["app", "lib", "config", "scripts"].flatMap(sources).concat("proxy.ts");
    expect(files.length).toBeGreaterThan(100);
    // What reaches PostHog (D77) is scanned like the rest, never allowed.
    expect(files).toEqual(
      expect.arrayContaining([
        "lib/analytics/events.ts",
        "lib/analytics/ingest.ts",
        "lib/analytics/posthog.ts",
        "lib/analytics/region.ts",
        "lib/analytics/sanitise.ts",
        "app/_ui/PostHogAnalytics.tsx",
        "app/ingest/[...path]/route.ts",
      ]),
    );
    // What goes to Groq (D81) is scanned too: the client, the prompts, the glossary and the draft route.
    expect(files).toEqual(
      expect.arrayContaining([
        "lib/ai/groq.ts",
        "lib/ai/notice-writing.ts",
        "lib/ai/glossary.ts",
        "app/(private)/api/w/[slug]/notices/draft/route.ts",
      ]),
    );
    const offenders = files
      .filter((f) => !ALLOWED.some((a) => a.test(relative(".", f))))
      .flatMap((f) => {
        // Comments may name a field ("reading 'x'"); only code counts.
        const source = readFileSync(join(ROOT, f), "utf8")
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .replace(/^\s*\/\/.*$/gm, "");
        const hits = [
          ...NAMED.filter((k) => named(k).test(source)),
          ...SHORT.filter((k) => literal(k).test(source)),
        ];
        return hits.map((k) => `${f}: ${k}`);
      });
    expect(
      offenders,
      "D71: a roster field kept for the workspace is read outside lib/repo, lib/private, the collector and lib/raw-json.ts. Read it in lib/private behind requireWorkspace, or leave it in raw_json (.claude/rules/private.md).",
    ).toEqual([]);
  });

  it("are never kept in a cache shared between workspaces or viewers (issue 471)", () => {
    // Next's data cache (unstable_cache, "use cache", tags) serves one value to every request; the workspace
    // reads each request's own rows instead. React's `cache` lasts one server request, keyed by its
    // arguments: it is allowed only in the desk's per-request read of its workspace row (issue 892, D141
    // amendment 2026-12-02), and nowhere else here, so each new use is reviewed.
    const shared = /["']next\/cache["']|unstable_cache|["']use cache["']|\bcacheTag\b/;
    const reactCache = /import\s*{[^}]*\bcache\b[^}]*}\s*from\s*["']react["']/;
    const perRequest = ["app/(private)/_ui/desk-workspace.ts"];
    const files = ["app/(private)", "lib/private", "lib/repo"].flatMap(sources);
    expect(files.length).toBeGreaterThan(100);
    expect(
      files.filter((f) => {
        const source = readFileSync(join(ROOT, f), "utf8");
        return shared.test(source) || (reactCache.test(source) && !perRequest.includes(f));
      }),
      "Issue 471: a cache shared between requests (next/cache, 'use cache', cache tags) in app/(private), lib/private or lib/repo, or React cache outside app/(private)/_ui/desk-workspace.ts (issue 892). Read the request's own rows from the database instead.",
    ).toEqual([]);
  });
});
