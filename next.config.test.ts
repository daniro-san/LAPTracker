import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { builtinModules, createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, matchesGlob, relative } from "node:path";

import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { describe, expect, it, vi } from "vitest";

import { BADGE_CACHE } from "./lib/badges";
import nextConfig, { OCR_ROUTES, OCR_RUNTIME } from "./next.config";

// Tracing does not follow Tesseract.js's worker thread, so next.config.ts lists what that thread
// requires (OCR_RUNTIME). v5.8.1 shipped without bmp-js and the worker died at its first require.
const root = import.meta.dirname;
const tesseract = dirname(realpathSync(join(root, "node_modules", "tesseract.js", "package.json")));
const workerScript = join(tesseract, "src", "worker-script");

/** The worker thread's .js files: the browser ones never run on the server. */
const sources = readdirSync(workerScript, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".js") && !file.startsWith("browser"))
  .map((file) => join(workerScript, file));

/** Each package a source requires by name, with the file that requires it. */
const required = sources.flatMap((file) =>
  [...readFileSync(file, "utf8").matchAll(/require\(\s*['"]([^'"./][^'"]*)['"]\s*\)/g)]
    .map((match) => match[1] ?? "")
    .filter((spec) => !builtinModules.includes(spec.replace(/^node:/, "")))
    .map((spec) => ({ file, spec, name: spec.split("/")[0] ?? "" })),
);

describe("the OCR routes' runtime (next.config.ts)", () => {
  it("covers every package the worker thread requires, where the worker resolves it", () => {
    expect(required.map((r) => r.name)).toContain("bmp-js");
    for (const { file, spec, name } of required) {
      expect(() => createRequire(file).resolve(spec), spec).not.toThrow();
      // pnpm links each dependency next to tesseract.js; the worker resolves it through that link.
      const shipped = relative(root, join(dirname(tesseract), name, "package.json"));
      const covered = OCR_RUNTIME.some((glob) => matchesGlob(shipped, glob.replace(/^\.\//, "")));
      expect(covered, `${name} (${relative(root, file)}) is not in OCR_RUNTIME`).toBe(true);
    }
  });
});

describe("the routes that read pictures (next.config.ts)", () => {
  it("ship the OCR: every route that reaches the reader is in OCR_ROUTES", () => {
    const app = join(root, "app");
    const readers = readdirSync(app, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith("route.ts"))
      .filter((f) => /\b(readUpload|openOcr|runJob)\b/.test(readFileSync(join(app, f), "utf8")))
      // The route's address: no route group, [slug] matched by `*`.
      .map((f) => `/${f.replace(/\/route\.ts$/, "").replace(/\([^)]*\)\//g, "")}`)
      .map((path) => path.replace(/\[[^\]]+\]/g, "x"));
    expect(readers.length).toBeGreaterThan(0);
    for (const path of readers) {
      expect(
        OCR_ROUTES.some((glob) => matchesGlob(path, glob)),
        path,
      ).toBe(true);
    }
  });
});

describe("the preset badges (next.config.ts, lib/badges.ts)", () => {
  it("rewrites the built badges onto their files with a year's cache, and leaves the rest to the route's own", async () => {
    const root = mkdtempSync(join(tmpdir(), "badges-"));
    mkdirSync(join(root, "public/img/badge"), { recursive: true });
    writeFileSync(join(root, "public/img/badge/101.png"), "png");
    vi.spyOn(process, "cwd").mockReturnValue(root);

    const rewrites = (await nextConfig.rewrites?.()) as { source: string }[];
    expect(rewrites.map((r) => r.source)).toEqual(["/img/badge/:id(101)"]);
    const badgeHeaders = (await nextConfig.headers?.())?.filter((h) =>
      h.source.startsWith("/img/badge"),
    );
    expect(badgeHeaders).toEqual([
      {
        source: "/img/badge/:id(101)",
        headers: [{ key: "Cache-Control", value: BADGE_CACHE }],
      },
    ]);
    // 105 has no file: the route answers it, with its own cache (a 404 for 5 minutes, D22).
    expect(getPathMatch(badgeHeaders?.[0]?.source ?? "")("/img/badge/105")).toBe(false);
    vi.restoreAllMocks();
  });
});
