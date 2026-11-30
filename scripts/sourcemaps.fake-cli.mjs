// A stand-in for posthog-cli 0.20.0 in scripts/sourcemaps.test.ts: no network. In 0.20.0's order it writes the
// chunk-id header and comment into every script that has a map, "uploads", strips the map comments, then renames
// and deletes the maps. Its first argument says how it goes wrong; its second is a file it logs to.
import { spawn } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const [mode, log, ...args] = process.argv.slice(2);
const dir = args[args.indexOf("--directory") + 1] ?? "";

// A child in the CLI's group that ignores SIGTERM and keeps writing a script of the copy, for 5 s at most, so
// a broken stop never leaves it running.
if (mode === "late-child") {
  process.on("SIGTERM", () => {});
  appendFileSync(log, `child ${process.pid}\n`);
  for (let i = 0; i < 250; i++) {
    try {
      writeFileSync(args[0] ?? "", "LATE WRITE");
    } catch {
      // The copy is gone.
    }
    await sleep(20);
  }
  process.exit(0);
}

appendFileSync(log, `${JSON.stringify({ args, env: process.env })}\n`);
const files = readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && /\.(js|mjs|cjs)$/.test(e.name))
  .map((e) => join(e.parentPath, e.name));
const pairs = files.flatMap((file) => {
  const text = readFileSync(file, "utf8");
  const ref = /\/\/# sourceMappingURL=(.+)\s*$/.exec(text)?.[1];
  const map = ref ? join(dirname(file), ref) : `${file}.map`;
  return existsSync(map) ? [{ file, map, text }] : [];
});
const G =
  '"undefined"!=typeof window?window:"undefined"!=typeof global?global:"undefined"!=typeof globalThis?globalThis:"undefined"!=typeof self?self:{}';
const id = (i) => `0e9b3c7a-5d1f-52a8-b6c4-${String(i).padStart(12, "0")}`;
const release = "01890f3e-7c1b-7d54-9a3b-5f0e6d2c1b4a";
const injected = pairs.map(
  (p, i) =>
    `!function(){try{var e=${G};e._posthogReleaseId=e._posthogReleaseId||"${release}";var n=(new e.Error).stack;n&&(e._posthogChunkIds=e._posthogChunkIds||{},e._posthogChunkIds[n]="${id(i)}")}catch(e){}}();${p.text}\n//# chunkId=${id(i)}`,
);
pairs.forEach((p, i) => {
  if (i === pairs.length - 1 && (mode === "killed" || mode === "crash-exit0")) {
    writeFileSync(p.file, injected[i].slice(0, injected[i].length / 2));
    if (mode === "crash-exit0") process.exit(0); // what the Node wrapper does after a SIGSEGV
    process.kill(process.pid, "SIGKILL");
  }
  writeFileSync(p.file, injected[i]);
});
if (mode === "fail" || (mode === "fail-second" && dir.endsWith("1"))) process.exit(1);
if (mode === "hang") {
  spawn(process.execPath, [import.meta.filename, "late-child", log, pairs[0].file], {
    stdio: "ignore",
  });
  await sleep(10_000); // past any time limit of the tests, and then gone
  process.exit(0);
}
pairs.forEach((p, i) => {
  const done = injected[i].replace(/\/\/# sourceMappingURL=.*\n(?=\/\/# chunkId=)/, "");
  // Header intact, body cut short, map deleted below, exit 0: only the exact-bytes check can catch it.
  writeFileSync(p.file, mode === "cut-clean" && i === pairs.length - 1 ? done.slice(0, -40) : done);
});
for (const p of pairs) {
  const staged = join(dirname(p.map), `${basename(p.map)}.${process.pid}.posthog-delete`);
  renameSync(p.map, staged);
  if (mode !== "leave-delete") rmSync(staged);
}
