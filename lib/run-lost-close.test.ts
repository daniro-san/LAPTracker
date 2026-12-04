// A run whose close was stored but whose answer was lost (issue 961): it is a finished run, so it answers ok
// and sends its messages once, as a run whose answer arrived. Unless another run took the row over before the
// check: then it sends nothing. The real collector on PGlite.
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { later, newRound, ORIGIN, stored } from "./rerun.test-helpers";
import { executeSnapshot } from "./run";
import { runLogs } from "./schema";

// The run's close is stored, then its answer is lost; with `takeover`, another run first re-runs the closed
// row and closes it again under its own claim.
const lose = vi.hoisted(() => ({ takeover: false }));
vi.mock("./repo/snapshots", async (original) => {
  const real = await original<typeof import("./repo/snapshots")>();
  return {
    ...real,
    finishSnapshot: async (...args: Parameters<typeof real.finishSnapshot>) => {
      const [db, claim, result] = args;
      await real.finishSnapshot(...args);
      if (lose.takeover) {
        lose.takeover = false;
        const closed = { id: claim.id, status: result.status, startedAt: claim.startedAt };
        const newer = { id: claim.id, startedAt: later(3) };
        await real.startSnapshot(db, 0, "before", newer.startedAt, closed);
        await real.finishSnapshot(db, newer, result);
      }
      throw new Error("Connection terminated unexpectedly");
    },
  };
});
vi.mock("./event-image", () => ({ eventImage: async () => new Uint8Array([1]) }));

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const codes = async () =>
  (await db.select({ code: runLogs.code }).from(runLogs)).map((l) => l.code);

it("answers ok and sends the Start's two messages, once", async () => {
  const r = await newRound(db);
  const outcome = await executeSnapshot(r.ctx, db, {
    event: r.event,
    phase: "before",
    force: false,
    origin: ORIGIN,
  });

  expect(outcome).toMatchObject({ ok: true, summary: { status: "complete" } });
  expect(await stored(db, r.event.id, "before")).toMatchObject({ status: "complete" });
  expect(r.posts).toHaveLength(2);
  expect(await codes()).toContain("snapshot.close_answer_lost");
  expect(await codes()).not.toContain("run.crashed");
});

it("sends nothing when another run took the row over before the check", async () => {
  const r = await newRound(db);
  lose.takeover = true;
  const outcome = await executeSnapshot(r.ctx, db, {
    event: r.event,
    phase: "before",
    force: false,
    origin: ORIGIN,
  }).finally(() => (lose.takeover = false));

  expect(outcome).toMatchObject({ ok: false, status: 500, code: "run_failed" });
  expect(await stored(db, r.event.id, "before")).toMatchObject({
    status: "complete",
    startedAt: later(3),
  });
  expect([r.posts, r.edits]).toEqual([[], []]);
  expect(await codes()).not.toContain("snapshot.close_answer_lost");
});
