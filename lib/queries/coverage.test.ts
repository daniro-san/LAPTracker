// Which of an event's alliances a view is missing (PR 945, UX review item 1): from the event's own list, so an
// alliance a reading never reached, which has no row, is missing too.
import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { allianceSnapshots, events } from "../schema";
import { eventSeed, type Rosters } from "../so-far.test-helpers";
import { coverageOf, expectedAlliances } from "./coverage";
import { getEventPage } from "./event-page";
import { eventPulses } from "./fight-clock";
import { completeRange, killsRange, pickRange, rangeReads } from "./kills-range";
import { eventProgress, progressRows } from "./live";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const at = (hhmm: string) => new Date(`2026-11-28T${hhmm}:00Z`);
const { newEvent, reading } = eventSeed(() => db, at);

/** One member each; alliance 1 gains most. */
const rosters = (ids: number[], step: number): Rosters =>
  Object.fromEntries(ids.map((id) => [id, [[id * 10, 100 + step * (1000 - id)]]]));
const without = (ids: number[], gone: number[]) => ids.filter((id) => !gone.includes(id));
const list = (ids: number[]) => db.update(events).set({ allianceIds: ids });

async function failRow(snapshotId: number, unionId: number) {
  await db
    .insert(allianceSnapshots)
    .values({ snapshotId, unionId, source: "v1", isFresh: false, error: "v1 timeout" });
}

async function rangeOf(id: number) {
  const reads = (await rangeReads(db, id)) ?? [];
  const range = pickRange(reads, {});
  if (!range) throw new Error("a range");
  return { reads, range, data: await killsRange(db, id, range.from, range.to) };
}

describe("an alliance missing from a range", () => {
  const ALL = [1, 2, 3];
  for (const gone of [1, 3]) {
    for (const [side, from, to] of [
      ["From", true, false],
      ["To", false, true],
      ["both", true, true],
    ] as const) {
      for (const failed of [false, true]) {
        it(`${gone === 1 ? "the leader" : "the last one"}, from ${side}, with ${failed ? "a failed row" : "no row"}`, async () => {
          const id = await newEvent();
          await list(ALL);
          const ids = (missing: boolean) => (missing ? without(ALL, [gone]) : ALL);
          const start = await reading(id, "before", "12:00", rosters(ids(from), 0));
          const sample = await reading(id, "sample", "12:15", rosters(ids(to), 1));
          if (failed && from) await failRow(start, gone);
          if (failed && to) await failRow(sample, gone);

          const { data } = await rangeOf(id);
          expect(data.coverage).toEqual({
            expected: 3,
            covered: without(ALL, [gone]),
            missing: [gone],
          });
          expect(data.unread.map((a) => a.unionId)).toEqual([gone]);
        });
      }
    }
  }

  it("names all 11 of 20 that a reading cut short never reached, and links the latest complete range", async () => {
    const all = Array.from({ length: 20 }, (_, i) => i + 1);
    const gone = all.slice(0, 11);
    const id = await newEvent();
    await list(all);
    await reading(id, "before", "12:00", rosters(all, 0));
    await reading(id, "sample", "12:15", rosters(all, 1));
    await reading(id, "sample", "12:30", rosters(without(all, gone), 2));

    const { reads, range, data } = await rangeOf(id);
    expect(data.coverage).toEqual({ expected: 20, covered: without(all, gone), missing: gone });
    const full = completeRange(reads, range);
    expect([full?.from.key, full?.to.key]).toEqual(["start", "2026-11-28T12:15Z"]);

    // The same list in the standings (who leads), and in the event's share of kills on the fight clock.
    const progress = await eventProgress(db, id, { now: at("12:31"), everyMin: 15, windowMin: 45 });
    expect(progress?.coverage).toEqual({ expected: 20, covered: all, missing: [] });
    const [pulse] = await eventPulses(db, [{ id, done: false }], {
      everyMin: 15,
      serverTz: "UTC",
      rowsOf: (event) => progressRows(db, event),
    });
    expect(pulse?.coverage).toEqual(progress?.coverage);
  });

  it("offers no complete range when there is none", async () => {
    const id = await newEvent();
    await list(ALL);
    await reading(id, "before", "12:00", rosters([2, 3], 0));
    await reading(id, "sample", "12:15", rosters(ALL, 1));
    const { reads, range } = await rangeOf(id);
    expect(completeRange(reads, range)).toBeNull();
  });
});

describe("an alliance no reading has a row for", () => {
  it("is missing from the standings, the fight clock and the finished event's page", async () => {
    const id = await newEvent();
    await list([1, 2, 3]);
    await reading(id, "before", "12:00", rosters([2, 3], 0));
    await reading(id, "sample", "12:15", rosters([2, 3], 1));
    const expected = { expected: 3, covered: [2, 3], missing: [1] };

    const progress = await eventProgress(db, id, { now: at("12:16"), everyMin: 15, windowMin: 45 });
    expect(progress?.coverage).toEqual(expected);
    const [pulse] = await eventPulses(db, [{ id, done: false }], {
      everyMin: 15,
      serverTz: "UTC",
      rowsOf: (event) => progressRows(db, event),
    });
    expect(pulse?.coverage).toEqual(expected);

    await reading(id, "after", "16:00", rosters([2, 3], 2));
    expect((await getEventPage(db, id, 45)).page?.coverage).toEqual(expected);
  });
});

describe("expectedAlliances", () => {
  it("is not known, and never guessed from the rows, when the list is empty", async () => {
    const id = await newEvent();
    await list([]);
    await reading(id, "before", "12:00", rosters([1, 2], 0));
    await reading(id, "sample", "12:15", rosters([1, 2], 1));
    expect((await expectedAlliances(db, [id])).get(id)).toBeNull();
    const { reads, range, data } = await rangeOf(id);
    expect(data.coverage).toEqual({ expected: null, covered: [1, 2], missing: [] });
    expect(completeRange(reads, range)).toBeNull();
  });

  it("is not known when a stored row is not on the list, and logs a code only", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const id = await newEvent();
    const other = await newEventAt("2026-12-05");
    await list([1, 2]);
    const start = await reading(id, "before", "12:00", rosters([1, 2], 0));
    await failRow(start, 987_654);
    const lists = await expectedAlliances(db, [id, other]);
    expect([lists.get(id), lists.get(other)]).toEqual([null, [1, 2]]);
    expect(warn.mock.calls).toEqual([["event.alliance_list", { code: "unlisted" }]]);
    await db
      .delete(allianceSnapshots)
      .where(and(eq(allianceSnapshots.snapshotId, start), eq(allianceSnapshots.unionId, 987_654)));
    expect((await expectedAlliances(db, [id])).get(id)).toEqual([1, 2]);
    warn.mockRestore();
  });

  async function newEventAt(day: string) {
    const on = (time: string) => new Date(`${day}T${time}:00Z`);
    const [row] = await db
      .insert(events)
      .values({
        name: "Another event",
        eventAtUtc: on("14:00"),
        allianceIds: [],
        beforeAt: on("12:00"),
        afterAt: on("16:00"),
      })
      .returning({ id: events.id });
    return (row as { id: number }).id;
  }
});

describe("coverageOf", () => {
  it("counts each alliance once, in the list's order", () => {
    expect(coverageOf([3, 1, 2], [2, 2])).toEqual({ expected: 3, covered: [2], missing: [3, 1] });
  });
});
