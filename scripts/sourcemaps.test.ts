// The build's source-map step (D115), with a stand-in for posthog-cli (sourcemaps.fake-cli.mjs): nothing is sent
// to PostHog. After every run the shipped scripts are byte for byte what Next built, or the whole checked set.
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { finishSourceMaps, MAP_DIRS, POSTHOG_PROJECT_ID } from "./sourcemaps";

let root = "";
const home = process.cwd();
const fake = join(import.meta.dirname, "sourcemaps.fake-cli.mjs");
const KEY = { POSTHOG_PERSONAL_API_KEY: "phx_test" };

/** The CLI stand-in, going wrong as `mode` says; it logs to `log`. */
const cli = (mode: string) => [process.execPath, fake, mode, join(root, "log")];
const logged = () =>
  readFileSync(join(root, "log"), "utf8")
    .trim()
    .split("\n")
    .filter((l) => l.startsWith("{"))
    .map((l) => JSON.parse(l) as { args: string[]; env: Record<string, string> });

/**
 * A project after `next build`, as the build's working directory: a browser chunk whose map has another name
 * (Turbopack links it by its comment), a stylesheet with a map, a server chunk with its map beside it, and a
 * server manifest with no map.
 */
const SCRIPTS = {
  ".next/static/chunks/a.js":
    "self.TURBOPACK.push([1, () => {}]);\n//# sourceMappingURL=a-0f3e.js.map",
  ".next/server/chunks/ssr/b.js":
    'module.exports=[1,a=>{"use strict";a.s([])}];\n//# sourceMappingURL=b.js.map',
};
function built(): readonly string[] {
  root = mkdtempSync(join(tmpdir(), "maps-"));
  process.chdir(root);
  mkdirSync(".next/static/chunks", { recursive: true });
  mkdirSync(".next/server/chunks/ssr", { recursive: true });
  for (const [file, text] of Object.entries(SCRIPTS)) writeFileSync(file, text);
  writeFileSync(".next/static/chunks/a-0f3e.js.map", "{}");
  writeFileSync(".next/static/chunks/c.css", "a{}\n/*# sourceMappingURL=c.css.map */");
  writeFileSync(".next/static/chunks/c.css.map", "{}");
  writeFileSync(".next/server/chunks/ssr/b.js.map", "{}");
  writeFileSync(".next/server/pages-manifest.json", "{}");
  return MAP_DIRS;
}
const maps = () =>
  MAP_DIRS.flatMap((d) => readdirSync(d, { recursive: true }).map(String)).filter((f) =>
    /\.map\b/.test(f),
  );
/** Every shipped script is exactly as Next built it, and no map is left. */
function asBuilt() {
  for (const [file, text] of Object.entries(SCRIPTS)) expect(readFileSync(file, "utf8")).toBe(text);
  expect(readFileSync(".next/static/chunks/c.css", "utf8")).toBe(
    "a{}\n/*# sourceMappingURL=c.css.map */",
  );
  expect(maps()).toEqual([]);
}

afterEach(() => {
  process.chdir(home);
  rmSync(root, { recursive: true, force: true });
});

describe("finishSourceMaps (D115)", () => {
  it("(f) a finished upload ships both directories' scripts with their chunk ids, and no map", async () => {
    const said = await finishSourceMaps(KEY, built(), cli("ok"));
    expect(said).toBe(
      "source maps: .next/static and .next/server uploaded, 2 chunks got ids; 3 left-over map files deleted",
    );
    for (const [file, text] of Object.entries(SCRIPTS)) {
      const shipped = readFileSync(file, "utf8");
      expect(shipped).toMatch(
        /^!function\(\)\{try\{.*_posthogChunkIds\[n\]="[0-9a-f-]{36}"\)\}catch\(e\)\{\}\}\(\);/,
      );
      expect(
        shipped.endsWith(
          `${text.split("\n")[0]}\n//# chunkId=${/"([0-9a-f-]{36})"\)\}catch/.exec(shipped)?.[1]}`,
        ),
      ).toBe(true);
    }
    expect(maps()).toEqual([]);
  });

  it("runs the CLI on copies, never on the shipped folders, with only PATH, HOME and POSTHOG_CLI_*", async () => {
    await finishSourceMaps(
      {
        ...KEY,
        PATH: "/usr/bin",
        HOME: "/home/build",
        POSTHOG_CLI_DRY_RUN: "true",
        DATABASE_URL: "postgres://lap:secret@db.example/lap",
        CRON_SECRET: "c".repeat(32),
        VERCEL_GIT_COMMIT_SHA: "abc123",
      },
      built(),
      cli("ok"),
    );
    const runs = logged();
    expect(runs).toHaveLength(2);
    for (const { args, env } of runs) {
      const dir = args[args.indexOf("--directory") + 1] ?? "";
      expect(dir).toContain("/lap-maps-");
      expect(args).toEqual([
        "sourcemap",
        "process",
        "--directory",
        dir,
        "--delete-after",
        "--release-name",
        "laptracker",
        "--release-version",
        "abc123",
      ]);
      expect(
        Object.keys(env)
          .filter((k) => k !== "__CF_USER_TEXT_ENCODING")
          .sort(),
      ).toEqual([
        "HOME",
        "PATH",
        "POSTHOG_CLI_API_KEY",
        "POSTHOG_CLI_DRY_RUN",
        "POSTHOG_CLI_HOST",
        "POSTHOG_CLI_PROJECT_ID",
      ]);
      expect(env.POSTHOG_CLI_API_KEY).toBe("phx_test");
      expect(env.POSTHOG_CLI_PROJECT_ID).toBe(POSTHOG_PROJECT_ID);
      expect(args.join(" ")).not.toContain("phx_test");
    }
  });

  it("without the key: runs nothing, and deletes every map and left-over .posthog-delete map", async () => {
    const dirs = built();
    writeFileSync(".next/server/chunks/ssr/b.js.map.123.posthog-delete", "{}");
    const said = await finishSourceMaps({}, dirs, cli("ok"));
    expect(existsSync(join(root, "log"))).toBe(false);
    expect(said).toBe(
      "source maps: no POSTHOG_PERSONAL_API_KEY, nothing uploaded; 4 left-over map files deleted",
    );
    asBuilt();
    expect(existsSync(".next/server/pages-manifest.json")).toBe(true);
  });

  it("(a) the server's upload changes its copy and fails: neither directory changes, and the build goes on", async () => {
    const said = await finishSourceMaps(KEY, built(), cli("fail-second"));
    expect(said).toBe(
      "source maps: .next/server upload failed (exit 1); no chunk changed; 3 left-over map files deleted",
    );
    asBuilt();
  });

  it("(b) a CLI killed while writing a chunk changes nothing", async () => {
    const said = await finishSourceMaps(KEY, built(), cli("killed"));
    expect(said).toContain(".next/static upload failed (SIGKILL); no chunk changed");
    asBuilt();
  });

  it("(c) a CLI that crashes with exit 0 after cutting a chunk short is not taken for a success", async () => {
    const said = await finishSourceMaps(KEY, built(), cli("crash-exit0"));
    expect(said).toContain(
      ".next/static upload not used (chunks/a.js is not its chunk plus a chunk id); no chunk changed",
    );
    asBuilt();
  });

  it("(c) a CLI that cuts a chunk short after its header, deletes its map and exits 0 changes nothing", async () => {
    const said = await finishSourceMaps(KEY, built(), cli("cut-clean"));
    expect(said).toContain(
      ".next/static upload not used (chunks/a.js is not its chunk plus a chunk id); no chunk changed",
    );
    asBuilt();
  });

  it("(d) a CLI past its time limit is stopped with its child that ignores SIGTERM; nothing changes after", async () => {
    // The limit's timer is held back until the child has written its pid, so a slow machine cannot end the
    // CLI before its child exists; then it fires, as if the limit had just run out.
    const real = globalThis.setTimeout;
    let limit: (() => void) | undefined;
    const hold = (fn: (...args: unknown[]) => void, ms?: number, ...rest: unknown[]) =>
      ms === 500 ? ((limit = () => fn(...rest)), real(() => {}, 0)) : real(fn, ms, ...rest);
    const spy = vi.spyOn(globalThis, "setTimeout").mockImplementation(hold as typeof setTimeout);
    const run = finishSourceMaps(KEY, built(), cli("hang"), 500);
    const pid = () => /child (\d+)/.exec(readFileSync(join(root, "log"), "utf8"))?.[1];
    await vi.waitFor(() => expect(pid()).toBeDefined(), { timeout: 60_000, interval: 20 });
    expect(limit).toBeDefined();
    limit?.();
    const said = await run;
    spy.mockRestore();
    expect(said).toContain(".next/static upload stopped after 0.5 s; no chunk changed");
    // The CLI's group is gone once it returns, but the dead child's entry may stay until its new parent reaps
    // it, which a loaded machine can delay; so wait for the entry to go. A child that was not killed lives 5 s.
    await vi.waitFor(
      () =>
        expect(() => process.kill(Number(pid()), 0)).toThrow(
          expect.objectContaining({ code: "ESRCH" }),
        ),
      { timeout: 3_000, interval: 20 },
    );
    await new Promise((done) => setTimeout(done, 200));
    asBuilt();
  });

  it("(e) a CLI that leaves its maps as .posthog-delete files changes nothing, and no map ships", async () => {
    const said = await finishSourceMaps(KEY, built(), cli("leave-delete"));
    expect(said).toContain(
      ".next/static upload not used (its clean-up did not finish); no chunk changed",
    );
    asBuilt();
  });

  it("puts every chunk back when one cannot be written, and the build goes on", async () => {
    const dirs = built();
    chmodSync(".next/server/chunks/ssr/b.js", 0o444);
    const said = await finishSourceMaps(KEY, dirs, cli("ok"));
    chmodSync(".next/server/chunks/ssr/b.js", 0o644);
    expect(said).toContain("uploaded, but the chunks could not be written; no chunk changed");
    asBuilt();
  });

  it("fails the build when a map cannot be deleted", async () => {
    const dirs = built();
    chmodSync(".next/server/chunks/ssr", 0o555);
    try {
      await expect(finishSourceMaps({}, dirs)).rejects.toThrow();
    } finally {
      chmodSync(".next/server/chunks/ssr", 0o755);
    }
  });

  it("skips the upload but not the build when the chunks cannot be copied (no temporary folder)", async () => {
    const dirs = built();
    const was = process.env.TMPDIR;
    process.env.TMPDIR = join(root, "no-such-temp");
    let said: string;
    try {
      said = await finishSourceMaps(KEY, dirs, cli("ok"));
    } finally {
      process.env.TMPDIR = was;
    }
    expect(said).toBe(
      "source maps: not uploaded (no temporary folder: ENOENT); no chunk changed; 3 left-over map files deleted",
    );
    asBuilt();
  });
});
