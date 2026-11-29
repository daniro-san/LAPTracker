// What claimed-writes-postgres.test.ts writes, and how it stops a write just before its commit.
import { onTestFinished } from "vitest";

import type { Db } from "./db";
import { later, read, START } from "./rerun.test-helpers";

export const row = (kills: number) => ({
  ...read(7, START, kills),
  powerBoard: null,
  killsBoard: null,
  source: "v1" as const,
  isFresh: true,
  error: null,
});
export const members = read(7, START, 1).members;
export const closed = {
  status: "complete" as const,
  finishedAt: later(1),
  callsUsed: 1,
  quotaRemainingBefore: 1,
  quotaRemainingAfter: 1,
  quotaUnseenCalls: 0,
  boardPulledAt: null,
  error: null,
  durationMs: 1,
};

/** `db` whose transactions wait for `gate` after their last statement, just before the commit. */
export const pausedBeforeCommit = (db: Db, reached: () => void, gate: Promise<void>) =>
  new Proxy(db, {
    get: (target, key) =>
      key === "transaction"
        ? (...[work, config]: Parameters<Db["transaction"]>) =>
            target.transaction(async (tx) => {
              const result = await work(tx);
              reached();
              await gate;
              return result;
            }, config)
        : Reflect.get(target, key),
  });

/** A gate that also opens when its test ends, so a failed test leaves no transaction open for the next ones. */
export const signal = () => {
  let fire = () => {};
  const fired = new Promise<void>((resolve) => (fire = resolve));
  onTestFinished(() => fire());
  return { fire, fired };
};
