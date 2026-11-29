// After `next build` (D115): uploads the browser's and the server's source maps to PostHog's error tracking,
// so a stack frame points at our file, line and function, then makes sure no map is left in the deployment.
// - POSTHOG_PERSONAL_API_KEY set (Vercel, Sensitive): the scripts and maps of MAP_DIRS are copied to a temporary
//   folder, and `posthog-cli sourcemap process` runs on the copies, never on the files we ship. It injects each
//   chunk's id (the browser SDK, and lib/analytics/server.ts `stackFrames` for the server, read it back from
//   `globalThis._posthogChunkIds`), uploads the maps and deletes them (`--delete-after`).
//   The CLI is trusted for nothing (2026-11-29, #979): it runs in its own process group, which is stopped
//   whole after it ends or after UPLOAD_TIMEOUT_MS. Its exit code 0 is not proof (its Node wrapper exits 0 when
//   the binary crashes). Its copies are used only when every changed script is its original plus the CLI's
//   chunk-id header and comment, less its map comment, and that map was deleted. Then both directories'
//   changes are written, or neither. A failed, stopped or refused run is logged and does not fail the build:
//   the site ships the chunks as Next built them, and those stacks stay minified. The CLI gets only PATH,
//   HOME and the POSTHOG_CLI_* variables.
// - Not set (local builds, CI, previews without it): nothing is sent. No browser map was built
//   (next.config.ts); Turbopack writes the server's maps anyway.
// Either way every map (and a map the CLI left renamed, *.map.<pid>.posthog-delete) under MAP_DIRS is deleted.
// Last, the step proves that every script is what it meant to ship and no map is left; otherwise, or when the
// CLI's processes cannot be stopped, it fails the build. The key goes to the CLI's environment only; it is
// never printed.
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";

/** LAPTracker's PostHog project (D77), and the region's app host (lib/analytics/region.ts). */
export const POSTHOG_PROJECT_ID = "741657";
const POSTHOG_APP_HOST = "https://us.posthog.com";
export const STATIC_DIR = ".next/static";
/** The server's chunks: Turbopack writes a map beside each (1,053 maps in a local build, 2026-11-21). */
export const SERVER_DIR = ".next/server";
/** Uploaded, then emptied of maps, in this order. */
export const MAP_DIRS = [STATIC_DIR, SERVER_DIR];

/** Each directory's upload may take this long; past it the CLI is stopped and the build goes on without it. */
export const UPLOAD_TIMEOUT_MS = 120_000;
/** How long the CLI's process group gets after SIGTERM, then after SIGKILL, to be gone. */
const STOP_GRACE_MS = 2_000;

const SCRIPT = /\.(?:js|mjs|cjs)$/;
/** A map, or one the CLI renamed on its way to deleting it. */
const MAP = /\.map(?:\.\d+\.posthog-delete)?$/;

const filesIn = (dir: string) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name));

/**
 * What the CLI sees: PATH and HOME to start, its own POSTHOG_CLI_* settings, and the key, project and host.
 * Never the database URL, the other secrets or anything else the build has.
 */
function cliEnv(env: Record<string, string | undefined>, key: string): Record<string, string> {
  const passed = Object.entries(env).filter(
    (e): e is [string, string] =>
      e[1] !== undefined && (e[0] === "PATH" || e[0] === "HOME" || e[0].startsWith("POSTHOG_CLI_")),
  );
  return {
    ...Object.fromEntries(passed),
    POSTHOG_CLI_API_KEY: key,
    POSTHOG_CLI_PROJECT_ID: POSTHOG_PROJECT_ID,
    POSTHOG_CLI_HOST: POSTHOG_APP_HOST,
  };
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
/**
 * Is any process of the group still running? Signal 0 only asks; EPERM means one is there. A zombie also answers
 * signal 0, and on Linux one handed to a PID 1 that does not reap stays one; it can write nothing, so where
 * /proc exists (Vercel's Linux) the group counts only members whose state is not Z (zombie) or X (dead).
 */
function groupAlive(group: number): boolean {
  try {
    process.kill(-group, 0);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
  if (!existsSync("/proc/self/stat")) return true;
  return readdirSync("/proc")
    .filter((pid) => /^\d+$/.test(pid))
    .some((pid) => {
      let stat: string;
      try {
        stat = readFileSync(`/proc/${pid}/stat`, "utf8");
      } catch {
        return false; // it ended while we looked
      }
      // "pid (name) state ppid pgrp …"; the name may hold spaces and brackets, so read after the last ")".
      const [state, , pgrp] = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
      return Number(pgrp) === group && state !== "Z" && state !== "X";
    });
}
/** SIGTERM, then SIGKILL, to the whole group we started; true once none of it is left. */
async function stopGroup(group: number): Promise<boolean> {
  for (const signal of ["SIGTERM", "SIGKILL"] as const) {
    if (!groupAlive(group)) return true;
    try {
      process.kill(-group, signal);
    } catch {
      // It ended between the check and the signal.
    }
    const until = Date.now() + STOP_GRACE_MS;
    while (groupAlive(group) && Date.now() < until) await sleep(25);
  }
  return !groupAlive(group);
}

type Ended = { status: number | null; signal: NodeJS.Signals | null; timedOut: boolean };
/** Runs the CLI in its own process group with exactly `env`; returns once every process of that group is gone. */
async function runCli(
  command: readonly string[],
  args: string[],
  env: Record<string, string>,
  timeoutMs: number,
): Promise<Ended> {
  const [file = "", ...first] = command;
  // Exactly these variables; Next's types make NODE_ENV required on ProcessEnv, which the CLI needs not.
  const child = spawn(file, [...first, ...args], {
    env: env as NodeJS.ProcessEnv,
    stdio: "inherit",
    detached: true,
  });
  const exited = new Promise<Omit<Ended, "timedOut">>((done) => {
    child.once("exit", (status, signal) => done({ status, signal }));
    child.once("error", () => done({ status: null, signal: null }));
  });
  let timer: NodeJS.Timeout | undefined;
  const result = await Promise.race([
    exited,
    new Promise<"timeout">((done) => (timer = setTimeout(done, timeoutMs, "timeout"))),
  ]);
  clearTimeout(timer);
  // Also after a normal end: whatever it left running in its group is stopped.
  if (child.pid !== undefined && !(await stopGroup(child.pid)))
    throw new Error(
      "source maps: the CLI's processes could not be stopped; do not deploy this build",
    );
  return result === "timeout"
    ? { ...(await exited), timedOut: true }
    : { ...result, timedOut: false };
}

// The CLI's chunk-id header with a release (CODE_SNIPPET_WITH_RELEASE_TEMPLATE, @posthog/cli 0.20.0).
const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const quoted = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const HEAD = new RegExp(
  "^" +
    quoted(
      '!function(){try{var e="undefined"!=typeof window?window:"undefined"!=typeof global?global:"undefined"!=typeof globalThis?globalThis:"undefined"!=typeof self?self:{};e._posthogReleaseId=e._posthogReleaseId||"',
    ) +
    UUID +
    quoted(
      '";var n=(new e.Error).stack;n&&(e._posthogChunkIds=e._posthogChunkIds||{},e._posthogChunkIds[n]="',
    ) +
    `(${UUID})` +
    quoted('")}catch(e){}}();'),
);
/** `text` less its last sourceMappingURL line (looking past blank and chunkId lines), as the CLI strips it. */
function withoutMapComment(text: string): string {
  const lines = text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = (lines[i] ?? "").trim();
    if (line === "" || line.startsWith("//# chunkId=")) continue;
    if (/^\/\/[#@] sourceMappingURL=/.test(line)) lines.splice(i, 1);
    break;
  }
  return lines.join("");
}
/** The map Next linked to a script (its last sourceMappingURL comment, else X.js.map), relative to the folder. */
function mapOf(name: string, text: string): string {
  const ref = text
    .split("\n")
    .reverse()
    .map((line) => /^\/\/[#@] sourceMappingURL=(.+)$/.exec(line.trim())?.[1])
    .find((r) => r !== undefined);
  if (ref === undefined) return `${name}.map`;
  try {
    return join(dirname(name), decodeURIComponent(ref));
  } catch {
    return join(dirname(name), ref);
  }
}

type Change = { file: string; was: Buffer; now: Buffer };
/** One directory's copy after the CLI: the changes to ship, or why it is refused. */
function check(dir: string, copy: string, built: Map<string, Buffer>): Change[] | string {
  const left = filesIn(copy).map((f) => relative(copy, f));
  if (left.some((f) => f.endsWith(".posthog-delete"))) return "its clean-up did not finish";
  const scripts = new Set(left.filter((f) => SCRIPT.test(f)));
  if (scripts.size !== built.size || [...built.keys()].some((f) => !scripts.has(relative(dir, f))))
    return "its scripts are not the ones Next built";
  const changes: Change[] = [];
  for (const [file, was] of built) {
    const name = relative(dir, file);
    const now = readFileSync(join(copy, name)); // read once: these bytes are checked, and only these are shipped
    if (now.equals(was)) continue;
    const before = was.toString("utf8");
    const head = HEAD.exec(now.toString("utf8"));
    const whole =
      head &&
      now.equals(Buffer.from(withoutMapComment(`${head[0]}${before}\n//# chunkId=${head[1]}`)));
    if (!whole) return `${name} is not its chunk plus a chunk id`;
    if (existsSync(join(copy, mapOf(name, before)))) return "its clean-up did not finish";
    changes.push({ file, was, now });
  }
  return changes;
}

/** Copies a directory's scripts and maps to `copy`, each as a new file, so the CLI can write it whatever its mode. */
function copyScriptsAndMaps(dir: string, copy: string) {
  for (const f of filesIn(dir).filter((x) => SCRIPT.test(x) || x.endsWith(".map"))) {
    const to = join(copy, relative(dir, f));
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, readFileSync(f));
  }
}

const none = (said: string) => ({ said: `${said}; no chunk changed`, changes: [] });

/** The CLI on each copy in turn; the checked changes of all of them, or none and why. */
async function runEach(
  env: Record<string, string | undefined>,
  key: string,
  built: Map<string, Map<string, Buffer>>,
  copies: (readonly [string, string])[],
  command: readonly string[],
  timeoutMs: number,
): Promise<{ said: string; changes: Change[] }> {
  const version = env.VERCEL_GIT_COMMIT_SHA;
  const changes: Change[] = [];
  for (const [dir, copy] of copies) {
    const args = [
      "sourcemap",
      "process",
      "--directory",
      copy,
      "--delete-after",
      "--release-name",
      "laptracker",
    ];
    const ended = await runCli(
      command,
      [...args, ...(version ? ["--release-version", version] : [])],
      cliEnv(env, key),
      timeoutMs,
    );
    if (ended.timedOut) return none(`${dir} upload stopped after ${timeoutMs / 1000} s`);
    if (ended.status !== 0)
      return none(`${dir} upload failed (${ended.signal ?? `exit ${ended.status}`})`);
    const found = check(dir, copy, built.get(dir) ?? new Map());
    if (typeof found === "string") return none(`${dir} upload not used (${found})`);
    changes.push(...found);
  }
  // Exit 0 with nothing changed: a dry run, or nothing uploaded.
  if (changes.length === 0) return none("the CLI ended without changing a chunk");
  return {
    said: `${copies.map(([dir]) => dir).join(" and ")} uploaded, ${changes.length} chunks got ids`,
    changes,
  };
}

/** Runs the CLI on copies of `dirs`; the checked changes of all of them, or none and why. */
async function upload(
  env: Record<string, string | undefined>,
  key: string,
  built: Map<string, Map<string, Buffer>>,
  command: readonly string[],
  timeoutMs: number,
): Promise<{ said: string; changes: Change[] }> {
  let root: string;
  try {
    root = mkdtempSync(join(tmpdir(), "lap-maps-"));
  } catch (error) {
    return none(
      `not uploaded (no temporary folder: ${(error as NodeJS.ErrnoException).code ?? "error"})`,
    );
  }
  try {
    const copies = [...built.keys()].map((dir, i) => [dir, join(root, String(i))] as const);
    try {
      for (const [dir, copy] of copies) copyScriptsAndMaps(dir, copy);
    } catch (error) {
      return none(
        `not uploaded (the chunks could not be copied: ${(error as NodeJS.ErrnoException).code ?? "error"})`,
      );
    }
    return await runEach(env, key, built, copies, command, timeoutMs);
  } finally {
    try {
      rmSync(root, { recursive: true, force: true });
    } catch {
      // Only tidying: the copies were already read, and nothing ships from here.
    }
  }
}

/** Writes every change, or puts back the ones written; true when all are written. */
function publish(changes: Change[]): boolean {
  const written: Change[] = [];
  try {
    for (const c of changes) {
      written.push(c);
      writeFileSync(c.file, c.now);
    }
    return true;
  } catch {
    // Also the one that failed, which may be cut short. A failure here fails the build.
    for (const c of written) if (!readFileSync(c.file).equals(c.was)) writeFileSync(c.file, c.was);
    return false;
  }
}

/** Deletes every map, and every one the CLI left renamed, under `dirs`; returns how many. */
function deleteMaps(dirs: readonly string[]): number {
  let deleted = 0;
  for (const dir of dirs)
    for (const f of filesIn(dir).filter((x) => MAP.test(x))) {
      rmSync(f);
      deleted += 1;
    }
  return deleted;
}

/** Fails the build unless every script is what Next built or what was checked, and no map is left. */
function prove(built: Map<string, Map<string, Buffer>>, shipped: Map<string, Buffer>) {
  for (const [dir, scripts] of built) {
    const now = filesIn(dir);
    const wrong =
      now.find((f) => MAP.test(f)) ??
      (now.filter((f) => SCRIPT.test(f)).length !== scripts.size ? dir : undefined) ??
      [...scripts].find(
        ([f, was]) => !existsSync(f) || !readFileSync(f).equals(shipped.get(f) ?? was),
      )?.[0];
    if (wrong !== undefined)
      throw new Error(
        `source maps: ${relative(dir, wrong) || dir} is not what this build meant to ship; do not deploy it`,
      );
  }
}

/**
 * What `pnpm build` runs after Next; returns a line for the build log, without the key. `command` is the CLI
 * (a stand-in in the tests). Rejects, failing the build, when this build must not be deployed.
 */
export async function finishSourceMaps(
  env: Record<string, string | undefined>,
  dirs: readonly string[] = MAP_DIRS,
  command: readonly string[] = ["posthog-cli"],
  timeoutMs = UPLOAD_TIMEOUT_MS,
): Promise<string> {
  const built = new Map(
    dirs.map((dir) => [
      dir,
      new Map(
        filesIn(dir)
          .filter((f) => SCRIPT.test(f))
          .map((f) => [f, readFileSync(f)]),
      ),
    ]),
  );
  const key = env.POSTHOG_PERSONAL_API_KEY;
  let said = "no POSTHOG_PERSONAL_API_KEY, nothing uploaded";
  const shipped = new Map<string, Buffer>();
  if (key) {
    const done = await upload(env, key, built, command, timeoutMs);
    said = done.said;
    if (publish(done.changes)) for (const c of done.changes) shipped.set(c.file, c.now);
    else said = "uploaded, but the chunks could not be written; no chunk changed";
  }
  const deleted = deleteMaps(dirs);
  prove(built, shipped);
  return `source maps: ${said}; ${deleted} left-over map files deleted`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  finishSourceMaps(process.env).then(
    (said) => console.log(said),
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    },
  );
}
