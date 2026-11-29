// Nothing people see may use the new kills figures before every page changes at once (D173, issue 929). The
// release that changes them (PR D) deletes this whole file on purpose, in the same PR.
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../..");

/** The calculation, its reader and the one-off check; only the tick's call reaches them from outside. */
const OWN =
  /^lib\/(queries\/|repo\/)?kills(-types|-rules|-timeline|-rows|-calc-sql|-check|-check-run|-check-sql|-steps-sql|-checks|-compare|-pack)?\.ts$/;
const ALLOWED: Record<string, string[]> = { "app/api/tick/route.ts": ["@/lib/kills-check"] };

/** Every way to load one of them: a static, dynamic or re-exporting import, or require. */
const LOADS =
  /["'`]([^"'`\n]*\/kills(?:-types|-rules|-timeline|-rows|-calc-sql|-check|-check-run|-check-sql|-steps-sql|-checks|-compare|-pack)?(?:\.(?:ts|js))?)["'`]/g;
const loadsIn = (source: string) => [...source.matchAll(LOADS)].map((m) => m[1] ?? "");

it("has no production caller of the new kills figures except the one-off check in the tick", () => {
  const files = globSync("{app,lib,config,scripts,e2e}/**/*.{ts,tsx,mjs}", { cwd: ROOT })
    .map((f) => f.replaceAll("\\", "/"))
    .filter((f) => !/\.(test|test-helpers)\.tsx?$/.test(f) && !OWN.test(f));
  expect(files).toContain("app/_ui/public-reads.ts");
  const callers = files.flatMap((f) => {
    const used = loadsIn(readFileSync(join(ROOT, f), "utf8"));
    return used.filter((m) => !ALLOWED[f]?.includes(m)).map((m) => `${f}: ${m}`);
  });
  expect(callers).toEqual([]);
  expect(loadsIn(readFileSync(join(ROOT, "app/api/tick/route.ts"), "utf8"))).toEqual([
    "@/lib/kills-check",
  ]);
});

it("would find each way to use them, and not today's kills range", () => {
  for (const source of [
    'import { eventKills } from "@/lib/queries/kills";',
    'export * from "./kills";',
    'const { killsBetween } = await import("../kills.ts");',
    "require('./queries/kills-rows')",
  ])
    expect(loadsIn(source), source).toHaveLength(1);
  expect(loadsIn('import { killsRange } from "./kills-range";')).toEqual([]);
});
