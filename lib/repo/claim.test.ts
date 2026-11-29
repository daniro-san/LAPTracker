// INVARIANT run.single-claim: a takeover's condition names the claim it replaces (issue 951). Without Postgres, so
// it runs in CI; lib/claimed-writes-postgres-pauses.test.ts has two takeovers that wait at the same time.
import { expect, it } from "vitest";

import { EVENT_ID, fakeV1, makeDeps } from "../collector.test-helpers";
import { openTestDb } from "../db.test-helpers";
import { later, newRound, START } from "../rerun.test-helpers";
import { createRepo } from "./index";

it("lets only the first of two takeovers that read the same running row win, on either repo", async () => {
  const db = await openTestDb();
  const { event } = await newRound(db);
  const { repo: memory } = makeDeps(
    fakeV1(() => new Error("no read")),
    undefined,
    [],
  );
  for (const [repo, eventId] of [
    [createRepo(db), event.id],
    [memory, EVENT_ID],
  ] as const) {
    const id = (await repo.startSnapshot(eventId, "before", START, null)) ?? 0;
    const read = { id, status: "running" as const, startedAt: START };
    expect(await repo.startSnapshot(eventId, "before", later(3), read)).toBe(id);
    expect(await repo.startSnapshot(eventId, "before", later(4), read)).toBeNull();
    expect(await repo.findSnapshot(eventId, "before")).toEqual({ ...read, startedAt: later(3) });
  }
});
