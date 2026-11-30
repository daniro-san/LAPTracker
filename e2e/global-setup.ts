// Before the suite: a fresh e2e database (dropped and created again), the migrations through psql
// (scripts/db-local.mjs) and the seed. Local Postgres only. The outbound log is not touched here: the
// servers are already running, and a refusal during their start must stay in it.
import { spawnSync } from "node:child_process";

import { clockShift, clockSql } from "./clock";
import { BRIDGE_PORT, DATABASE_URL } from "./env";
import { seedSql } from "./fixtures/seed";
import { opponentSql } from "./fixtures/seed-kvk";

function run(command: string, args: string[], input?: string, env?: Record<string, string>) {
  const result = spawnSync(command, args, {
    input,
    encoding: "utf8",
    // libpq would follow these to another server (as in scripts/db-local.mjs).
    env: { ...process.env, PGHOSTADDR: undefined, PGSERVICE: undefined, ...env },
  });
  if (result.status !== 0) {
    throw new Error(`e2e setup: ${command} failed\n${result.stderr}`);
  }
}

/** The server's day changes at 02:00 UTC (UTC−2); a run across it would see two different "todays". */
const DAY_CHANGE_MARGIN_MS = 10 * 60_000;

/** How long to wait so the run starts at least DAY_CHANGE_MARGIN_MS after the day change; 0 when clear. */
export function waitForDayChange(nowMs: number): number {
  const now = new Date(nowMs);
  const change = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 2);
  const near = [change - 86_400_000, change, change + 86_400_000].find(
    (t) => Math.abs(nowMs - t) < DAY_CHANGE_MARGIN_MS,
  );
  return near === undefined ? 0 : near + DAY_CHANGE_MARGIN_MS - nowMs;
}

export default async function globalSetup() {
  // A required check must not fail on the clock: near the day change, wait it out (at most 20 minutes).
  const wait = waitForDayChange(Date.now());
  if (wait > 0) {
    console.log(
      `e2e: waiting ${Math.ceil(wait / 60_000)} min for the server's day change (02:00 UTC)`,
    );
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  const now = new Date();
  const url = new URL(DATABASE_URL);
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!name.includes("e2e")) throw new Error("E2E_DATABASE_URL's database name must contain e2e");
  // Before the drop, scripts/db-local.mjs's full check: the host is localhost or 127.0.0.1 for every reader
  // of the URL (no host, hostaddr or service parameter), then that the bridge is listening.
  const local = { DATABASE_URL: url.href, DB_LOCAL_BRIDGE_PORT: String(BRIDGE_PORT) };
  run("node", ["scripts/db-local.mjs", "check"], undefined, local);
  const admin = new URL(url.href);
  admin.pathname = "/postgres";
  const psql = (target: string, sql: string) =>
    run("psql", [target, "-X", "-q", "-v", "ON_ERROR_STOP=1"], sql);
  psql(admin.href, `drop database if exists "${name}" with (force);\ncreate database "${name}";\n`);
  // On another date (E2E_DATE), now() moves with the run's other clocks, before the migrations' defaults use it.
  if (clockShift() !== 0) psql(url.href, clockSql(name, clockShift()));
  run("node", ["scripts/db-local.mjs", "migrate"], undefined, local);
  // The specs lay out their dates from this same moment (seededAt).
  process.env.E2E_NOW = String(now.getTime());
  psql(url.href, seedSql(now));
  psql(url.href, opponentSql(now));
}
