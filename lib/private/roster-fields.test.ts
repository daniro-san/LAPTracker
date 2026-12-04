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
    const reexporters = new Set(
      ["app", "lib", "config", "scripts"]
        .flatMap(sources)
        .filter((f) => !GUARDED.some((g) => f.startsWith(`${g}/`)))
        .filter((f) => reexportsReactCache(code(f)))
        .map(stem),
    );
    const files = GUARDED.flatMap(sources);
    expect(files.length).toBeGreaterThan(100);
    expect(
      files.flatMap((f) => {
        const why = cacheOffence(f, code(f), reexporters);
        return why ? [`${f}: ${why}`] : [];
      }),
      "Issue 471: a cache shared between requests (next/cache, 'use cache', cache tags) in app/(private), lib/private or lib/repo, or React cache outside the one call in each of PER_REQUEST's files (issues 892, 1188). Read the request's own rows from the database instead.",
    ).toEqual([]);
  });

  it("keeps the page's door out of every route handler and Server Action (issue 1188)", () => {
    const files = ["app", "lib", "config"].flatMap(sources);
    const byStem = new Map(files.map((f) => [stem(f), f]));
    // Route handlers, metadata routes (also handlers, not renders) and Server Action files.
    const handler =
      /\/(route|icon|apple-icon|opengraph-image|twitter-image|sitemap|robots|manifest)\.(ts|tsx|mjs)$/;
    const doors = ["app", "lib"]
      .flatMap(sources)
      .filter((f) => handler.test(f) || /^\s*["']use server["']/m.test(code(f)));
    expect(doors.length).toBeGreaterThan(50);
    // The walk finds the door: imported directly, and through another module (Insights, via roll-call-page).
    expect(reaches("app/(private)/_ui/roll-call-page.ts", PAGE_DOOR, byStem)).toBe(true);
    expect(reaches("app/(private)/w/[slug]/insights/page.tsx", PAGE_DOOR, byStem)).toBe(true);
    expect(
      doors.filter((f) => reaches(f, PAGE_DOOR, byStem)),
      "Issue 1188: a route handler or Server Action reaches app/(private)/_ui/desk-door.ts, the page render's door. It serves a read-only seat (D181) and is shared only within a render: call requireWorkspace with requestCookies(request).",
    ).toEqual([]);
  });
});

// Issue 471's cache fence. Next's data cache (unstable_cache, "use cache", tags) serves one value to every
// request; the workspace reads each request's own rows instead. React's `cache` lasts one server request,
// keyed by its arguments: it is allowed only for the desk's per-request read of its workspace row (issue 892,
// D141 amendment 2026-12-02) and the page render's door (issue 1188, D141 amendment 2026-12-03), one call in
// each of those two files, so each new use is reviewed. React's cache is caught in
// every form a file can reach it: a named import, `React.cache` on a default or namespace import,
// `require("react")`, and a module elsewhere that re-exports it.
const GUARDED = ["app/(private)", "lib/private", "lib/repo"];
const PAGE_DOOR = "app/(private)/_ui/desk-door.ts";
const PER_REQUEST = ["app/(private)/_ui/desk-workspace.ts", PAGE_DOOR];
// `imageCache`: D182's cache of drawn photos on the app context, shared across requests and deployments.
const NEXT_CACHE =
  /["']next\/cache["']|unstable_cache|["']use cache["']|\bcacheTag\b|\bimageCache\b/;
const REACT = String.raw`["']react["']`;
const REQUIRE_REACT = String.raw`require\(\s*${REACT}\s*\)`;
const NAMED_REACT_CACHE = [
  new RegExp(String.raw`(?:import|export)\s*{[^}]*\bcache\b[^}]*}\s*from\s*${REACT}`),
  new RegExp(String.raw`export\s*\*\s*from\s*${REACT}`),
  new RegExp(String.raw`${REQUIRE_REACT}\s*\.\s*cache\b`),
  new RegExp(String.raw`{[^}]*\bcache\b[^}]*}\s*=\s*${REQUIRE_REACT}`),
];

/** Each file is read once per run: the issue 1188 walk visits the same modules from every door (issue 1236). */
const codeOf = new Map<string, string>();
/** A file's code without its comments, so a comment that names `React.cache(` is no use. */
const code = (f: string) => {
  let source = codeOf.get(f);
  if (source === undefined) {
    source = readFileSync(join(ROOT, f), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    codeOf.set(f, source);
  }
  return source;
};

/** A module path without its extension or `/index`, as an import names it. */
const stem = (f: string) => f.replace(/\.(ts|tsx|mjs)$/, "").replace(/\/index$/, "");

/** Whether `source` reaches React's `cache` in any form. */
function usesReactCache(source: string): boolean {
  if (NAMED_REACT_CACHE.some((r) => r.test(source))) return true;
  const bound = [
    ...source.matchAll(
      new RegExp(String.raw`import\s+(?:\*\s*as\s+)?(\w+)[^;]*?from\s*${REACT}`, "g"),
    ),
    ...source.matchAll(
      new RegExp(String.raw`(?:const|let|var)\s+(\w+)\s*=\s*${REQUIRE_REACT}`, "g"),
    ),
  ].map((m) => m[1]);
  return bound.some((name) => new RegExp(String.raw`\b${name}\s*\.\s*cache\b`).test(source));
}

/** A module that hands React's `cache` on to whoever imports it. */
const reexportsReactCache = (source: string) =>
  usesReactCache(source) &&
  /export\s*\*\s*from|export\s*{[^}]*\bcache\b[^}]*}|export\s+(?:const|function|let)\s+cache\b/.test(
    source,
  );

/** The modules `source` (at `file`) imports, as repo paths without extension. */
function importsOf(file: string, source: string): string[] {
  const specs = [...source.matchAll(/(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g)].map(
    (m) => m[1] ?? "",
  );
  return specs.flatMap((s) => {
    if (s.startsWith("@/")) return [stem(s.slice(2))];
    if (s.startsWith(".")) return [stem(relative(ROOT, join(ROOT, file, "..", s)))];
    return [];
  });
}

/** Whether `file` imports `target`, directly or through the modules it imports (`byStem`: the repo's files). */
function reaches(file: string, target: string, byStem: Map<string, string>): boolean {
  const seen = new Set([file]);
  const queue = [file];
  for (let next = queue.pop(); next; next = queue.pop()) {
    for (const found of importsOf(next, code(next)).map((m) => byStem.get(m))) {
      if (found === target) return true;
      if (!found || seen.has(found)) continue;
      seen.add(found);
      queue.push(found);
    }
  }
  return false;
}

/** Why a guarded file breaks the fence, or null. */
function cacheOffence(file: string, source: string, reexporters: Set<string>): string | null {
  if (NEXT_CACHE.test(source)) return "Next's cache";
  if (importsOf(file, source).some((m) => reexporters.has(m))) return "React cache re-exported";
  if (!usesReactCache(source)) return null;
  if (!PER_REQUEST.includes(file)) return "React cache";
  const calls = source.match(/\bcache\s*\(/g)?.length ?? 0;
  return calls === 1 ? null : `${calls} React cache calls (one allowed)`;
}

describe("the issue 471 cache fence", () => {
  const offence = (source: string, file = "lib/private/x.ts", reexporters = new Set<string>()) =>
    cacheOffence(file, source, reexporters);

  it.each([
    ['import { cache } from "react";\nconst r = cache(read);'],
    ['import * as React from "react";\nconst r = React.cache(read);'],
    ['import React from "react";\nconst r = React.cache(read);'],
    ['import React, { useState } from "react";\nconst r = React.cache(read);'],
    ['const r = require("react").cache(read);'],
    ['const { cache } = require("react");'],
    ['const R = require("react");\nconst r = R.cache(read);'],
    ['export { cache } from "react";'],
    ['import { unstable_cache } from "next/cache";'],
    ['"use cache";'],
    ["const image = await ctx.imageCache.read(key, 60, draw);"],
  ])("refuses %j in a guarded folder", (source) => {
    expect(offence(source)).not.toBeNull();
  });

  it("refuses a guarded import of a module elsewhere that re-exports React's cache", () => {
    expect(reexportsReactCache('export { cache } from "react";')).toBe(true);
    expect(reexportsReactCache('import { cache } from "react";\nexport { cache };')).toBe(true);
    // lib/page.ts uses React's cache but does not hand it on.
    expect(reexportsReactCache('import { cache } from "react";\nexport const f = cache(g);')).toBe(
      false,
    );
    const reexporters = new Set(["lib/memo"]);
    expect(offence('import { cache } from "@/lib/memo";', undefined, reexporters)).not.toBeNull();
    expect(offence('import { cache } from "../memo";', undefined, reexporters)).not.toBeNull();
  });

  it("allows one React cache call in the desk's workspace read and in the page's door, and only there", () => {
    const one = 'import { cache } from "react";\nconst r = cache(read);';
    for (const file of PER_REQUEST) {
      expect(offence(one, file)).toBeNull();
      expect(offence(`${one}\nconst s = cache(other);`, file)).toMatch(/one allowed/);
    }
    expect(offence(one)).toBe("React cache");
    expect(offence('import { useState } from "react";\nconst cached = memo.cache;')).toBeNull();
  });
});
