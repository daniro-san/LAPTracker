// A run whose close was stored but whose answer was lost (issue 961): it is a finished run, so it answers ok
// and sends its messages once, as a run whose answer arrived. The real collector on PGlite.
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { newRound, ORIGIN, stored } from "./rerun.test-helpers";
import { executeSnapshot } from "./run";
import { runLogs } from "./schema";

// The run's close is stored, then its answer is lost.
vi.mock("./repo/snapshots", async (original) => {
  const real = await original<typeof import("./repo/snapshots")>();
  return {
    ...real,
    finishSnapshot: async (...args: Parameters<typeof real.finishSnapshot>) => {
      await real.finishSnapshot(...args);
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
  const codes = (await db.select({ code: runLogs.code }).from(runLogs)).map((l) => l.code);
  expect(codes).toContain("snapshot.close_answer_lost");
  expect(codes).not.toContain("run.crashed");
});
