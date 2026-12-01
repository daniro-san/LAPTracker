// Origin of the Curse when window 1 is missing (issue 951, D160): window 2 is still read, a first End of window 1 is
// not taken from window 2's time, and nothing calls window 2 the whole event. The real tick, collector and
// readers on PGlite. Server time is UTC−2: the windows are 00:00–00:45 and 12:15–13:15 ST on 2026-12-05.
import { and, asc, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PUBLIC_WEBHOOK } from "./app-context.test-helpers";
import { chaos, NO_LATE_LIMIT, utc, W1_END, W2_START } from "./chaos.test-helpers";
import { runSample, runSnapshot } from "./collector";
import { IDS, minutes } from "./collector.test-helpers";
import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { getEventDetail, listEvents } from "./queries";
import { withGaps } from "./queries/window-gaps";
import { duePhases } from "./repo/events";
import { depsOf, listOf, newRound, ORIGIN, ROUND_IDS, setTracked } from "./rerun.test-helpers";
import { executeSnapshot } from "./run";
import { allianceSnapshots, events, snapshots } from "./schema";
import { UpstreamError } from "./sources/types";

vi.mock("./event-image", () => ({ eventImage: async () => new Uint8Array([1]) }));
vi.setConfig({ testTimeout: 60_000 });

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  await setTracked(db, "2026-12-04", IDS);
});

const phasesOf = (eventId: number) =>
  db
    .select({ phase: snapshots.phase, window: snapshots.windowN, status: snapshots.status })
    .from(snapshots)
    .where(eq(snapshots.eventId, eventId))
    .orderBy(asc(snapshots.id));

/** The event's detail and its place in the list, with their gaps at the context's time. */
async function readersOf({ event, clock }: Awaited<ReturnType<typeof chaos>>) {
  const detail = await getEventDetail(db, event.id);
  const listed = (await listEvents(db)).find((e) => e.id === event.id);
  if (!detail || !listed) throw new Error("event gone");
  return { detail: withGaps(detail, clock.now, 45), list: withGaps(listed, clock.now, 45) };
}

async function missing(c: Awaited<ReturnType<typeof chaos>>) {
  const { detail, list } = await readersOf(c);
  return { detail: detail.missingWindows, list: list.missingWindows };
}

describe("window 2 when window 1 never set the event's list", () => {
  it("reads its Before, its samples and its End with one list when window 1 never ran", async () => {
    const c = await chaos(db, "14:00");
    for (const [time, window] of [
      ["14:15", "before"],
      ["14:30", "sample"],
      ["15:15", "after"],
    ] as const) {
      const outcome = await c.tickAt(time);
      expect(outcome, window).toMatchObject({ outcome: { ok: true, summary: { phase: window } } });
      expect(outcome, window).toMatchObject({ outcome: { summary: { status: "complete" } } });
    }
    expect(await listOf(db, c.event.id)).toEqual(IDS);
    expect(new Set(c.v1.calls)).toEqual(new Set(IDS));
    expect(await missing(c)).toEqual({ detail: [1], list: [1] });
  });

  it("reads it when window 1's Start was killed, or failed, before it set a list", async () => {
    for (const status of ["running", "failed"] as const) {
      await truncateAll(db);
      await setTracked(db, "2026-12-04", IDS);
      const c = await chaos(db, "14:00");
      await db.insert(snapshots).values({
        eventId: c.event.id,
        phase: "before",
        startedAt: utc("02:00"),
        status,
      });

      expect(await c.tickAt("14:15")).toMatchObject({
        outcome: { summary: { phase: "before", status: "complete" } },
      });
      expect(await listOf(db, c.event.id)).toEqual(IDS);
      expect(await missing(c)).toEqual({ detail: [1], list: [1] });
    }
  });

  it("keeps window 1's list when its Start set one, even if the Start failed and the set has changed", async () => {
    const c = await chaos(db, "02:00");
    c.ctx.v1.fetchAlliance = () => Promise.reject(new UpstreamError(503));
    await c.tickAt("02:00");
    await setTracked(db, "2026-12-05", [67_120_099]);
    c.ctx.v1.fetchAlliance = c.v1.fetchAlliance;

    await c.tickAt("14:15");

    expect(await listOf(db, c.event.id)).toEqual(IDS);
  });

  it("sets no list when the event already has rows: they may have used another one", async () => {
    const c = await chaos(db, "14:00");
    const [old] = await db
      .insert(snapshots)
      .values({
        eventId: c.event.id,
        phase: "before",
        startedAt: utc("02:00"),
        status: "complete",
      })
      .returning({ id: snapshots.id });
    await db.insert(allianceSnapshots).values({
      snapshotId: old?.id as number,
      unionId: 67_120_099,
      source: "v1",
      isFresh: true,
    });

    expect(await c.tickAt("14:15")).toMatchObject({ outcome: { summary: { status: "failed" } } });

    expect(await listOf(db, c.event.id)).toEqual([]);
    expect(c.v1.calls).toEqual([]);
  });

  it("gives window 1's late Start and window 2's Before one list when they run at once", async () => {
    const r = await newRound(db, ROUND_IDS);
    const deps = [depsOf(db, r), depsOf(db, r)] as const;
    deps[1].repo.trackedAllianceIds = async () => [ROUND_IDS[0] as number, 67_120_099];
    const seen: number[][] = [];
    for (const d of deps) {
      const labels = d.repo.allianceLabels;
      d.repo.allianceLabels = (ids) => (seen.push(ids), labels(ids));
    }

    await Promise.all([
      runSnapshot(r.event.id, "before", deps[0]),
      runSnapshot(r.event.id, "before", deps[1], { window: 2 }),
    ]);

    const list = await listOf(db, r.event.id);
    expect(list.length).toBeGreaterThan(0);
    expect(seen).toEqual([list, list]);
  });

  it("never lets a sample or an End set the list", async () => {
    const r = await newRound(db);
    const runs = [
      await runSample(r.event.id, new Date(r.clock.now.getTime() + minutes(15)), depsOf(db, r), 2),
      await runSnapshot(r.event.id, "after", depsOf(db, r)),
      await runSnapshot(r.event.id, "after", depsOf(db, r), { window: 2 }),
    ];
    expect(runs.map((x) => x.status)).toEqual(["failed", "failed", "failed"]);
    expect(r.v1.calls).toEqual([]);
    expect(await listOf(db, r.event.id)).toEqual([]);
  });
});

// Without the 45-minute limits (lib/late-run-limit.test.ts), which normally come first.
describe("a first End of window 1 and the rule of window 2's Before", () => {
  it.each([
    ["early", "02:20"],
    ["on time", "02:45"],
    ["late, one millisecond before window 2's Before is due", "14:14:59.999"],
  ])("still runs %s", async (_, at) => {
    const c = await chaos(db, "02:00", NO_LATE_LIMIT);
    await c.tickAt("02:00");
    c.clock.now = new Date(`2026-12-05T${at.length > 5 ? at : `${at}:00`}Z`);
    expect(await c.press("after")).toMatchObject({ ok: true, summary: { status: "complete" } });
  });

  it.each([{}, { force: true }])(
    "is refused from when window 2's Before is due (%o), with no call, row or message",
    async (options) => {
      const c = await chaos(db, "02:00");
      await c.tickAt("02:00");
      c.clock.now = W2_START;
      const spent = [c.v1.calls.length, c.posts.length, c.edits.length];

      expect(await c.press("after", options)).toMatchObject({
        ok: false,
        status: 409,
        code: "window_over",
      });

      expect([c.v1.calls.length, c.posts.length, c.edits.length]).toEqual(spent);
      expect((await phasesOf(c.event.id)).map((p) => p.phase)).toEqual(["before"]);
    },
  );

  it("is never due in the tick once window 2's Before is, even with the longest due window", async () => {
    const c = await chaos(db, "02:00");
    const LONGEST_MIN = 240; // lib/env.ts: SNAPSHOT_WINDOW_MIN's maximum
    const due = async (at: Date) =>
      (await duePhases(db, at, minutes(LONGEST_MIN)))
        .filter((d) => d.event.id === c.event.id && d.window === 1 && d.phase === "after")
        .map((d) => d.phase);
    expect(await due(new Date(W1_END.getTime() + minutes(LONGEST_MIN) - 1))).toEqual(["after"]);
    expect(await due(W2_START)).toEqual([]);
  });

  it("does not limit a first Start of window 1, which only the 45-minute limits cover", async () => {
    const c = await chaos(db, "14:20", NO_LATE_LIMIT);
    expect(await c.press("before")).toMatchObject({ ok: true, summary: { status: "complete" } });
  });

  it("has no such limit in a manual round or a one-window event", async () => {
    const r = await newRound(db, ROUND_IDS);
    r.clock.now = new Date(r.clock.now.getTime() + minutes(60 * 24 * 3));
    const outcome = await executeSnapshot(r.ctx, db, {
      event: r.event,
      phase: "after",
      force: false,
      origin: ORIGIN,
    });
    expect(outcome).toMatchObject({ ok: true });
  });
});

describe("what readers are told about a missing window", () => {
  /** Ticks at each time, with every alliance read failing at the times in `down`. */
  async function run(times: string[], down: string[] = []) {
    const c = await chaos(db, "02:00");
    const good = c.ctx.v1.fetchAlliance;
    for (const time of times) {
      c.ctx.v1.fetchAlliance = down.includes(time)
        ? () => Promise.reject(new UpstreamError(503))
        : good;
      await c.tickAt(time);
    }
    return c;
  }

  it.each<[string, string[], string[], number[] | undefined]>([
    [
      "nothing, when both windows have their Start and End",
      ["02:00", "02:45", "14:15", "15:15"],
      [],
      undefined,
    ],
    ["window 1, when its Start is missing", ["02:45", "14:15", "15:15"], [], [1]],
    ["window 1, when its End is missing", ["02:00", "14:15", "15:15"], [], [1]],
    [
      "window 1, when no alliance was read at its Start but its End was read",
      ["02:00", "02:45", "14:15"],
      ["02:00"],
      [1],
    ],
    ["window 1, when no alliance was read at its End", ["02:00", "02:45", "14:15"], ["02:45"], [1]],
    ["window 1, once window 2's Before has run but not its End", ["02:00", "14:15"], [], [1]],
    ["nothing yet, before window 2 starts", ["02:00"], [], undefined],
  ])("%s", async (_, times, down, expected) => {
    const c = await run(times, down);
    expect(await missing(c)).toEqual({ detail: expected, list: expected });
  });

  /** As `run`, but at the times in `down` only the first alliance's read fails. */
  async function runPartly(times: string[], down: string[]) {
    const c = await chaos(db, "02:00");
    const good = c.ctx.v1.fetchAlliance;
    for (const time of times) {
      c.ctx.v1.fetchAlliance = (id, ...rest) =>
        down.includes(time) && id === IDS[0]
          ? Promise.reject(new UpstreamError(503))
          : good(id, ...rest);
      await c.tickAt(time);
    }
    return c;
  }
  const gaps = async (c: Awaited<ReturnType<typeof chaos>>) => {
    const { detail, list } = await readersOf(c);
    expect([list.missingWindows, list.partialWindows]).toEqual([
      detail.missingWindows,
      detail.partialWindows,
    ]);
    return { missing: detail.missingWindows, partial: detail.partialWindows };
  };
  const ALL = ["02:00", "02:45", "14:15", "15:15"];

  it.each<[string, string[], string[], number[] | undefined]>([
    ["window 1 is incomplete when one alliance was not read at its End", ALL, ["02:45"], [1]],
    ["window 1 is incomplete when one alliance was not read at its Start", ALL, ["02:00"], [1]],
    ["window 2 is incomplete when one was not read at its Before", ALL, ["14:15"], [2]],
    ["both are, when one was not read in either", ALL, ["02:45", "14:15"], [1, 2]],
    [
      "none is, when only the event's End lacks one: its own row says so",
      ALL,
      ["15:15"],
      undefined,
    ],
    ["nothing is, before window 2 starts", ["02:00", "02:45"], ["02:45"], undefined],
  ])("%s", async (_, times, down, partial) => {
    const c = await runPartly(times, down);
    expect(await gaps(c)).toEqual({ missing: undefined, partial });
  });

  it("window 2 is missing once its End has run without its Before, and not before that", async () => {
    const c = await run(["02:00", "02:45"]);
    c.clock.now = utc("15:15");
    await c.tickAt("15:15");
    expect(await gaps(c)).toEqual({ missing: [2], partial: undefined });
  });

  it("the End's public message says window 1 is incomplete, without calling it missing", async () => {
    const c = await runPartly(ALL, ["02:45"]);
    const last = [...c.posts, ...c.edits].filter((m) => m.url === PUBLIC_WEBHOOK).at(-1)?.content;
    expect(last).toContain("⚠ A reading in window 1 is incomplete or was interrupted.");
    expect(last).not.toContain("no usable");
  });

  it("the End's public message says window 1 is missing and shows no gains", async () => {
    const c = await run(["02:00", "14:15", "15:15"]);
    const texts = [...c.posts, ...c.edits]
      .filter((m) => m.url === PUBLIC_WEBHOOK)
      .map((m) => m.content);
    expect(texts.at(-1)).toContain("Window 1");
    expect(texts.at(-1)).toContain("whole event");
    expect(texts.at(-1)).not.toContain("▲");
    expect(texts[0]).not.toContain("whole event");
  });

  it("a one-window event's detail and list are as they were: no new field", async () => {
    const r = await newRound(db, ROUND_IDS);
    await runSnapshot(r.event.id, "before", depsOf(db, r));
    await runSnapshot(r.event.id, "after", depsOf(db, r));
    const [detail] = [await getEventDetail(db, r.event.id)];
    expect(detail).not.toHaveProperty("windowReads");
    expect((await listEvents(db))[0]).not.toHaveProperty("windowReads");
    const [row] = await db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.id, r.event.id), eq(events.manual, true)));
    expect(row?.id).toBe(r.event.id);
  });
});
