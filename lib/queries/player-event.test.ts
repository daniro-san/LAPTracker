import { readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import { findBlockedKeys } from "./blocked-keys";
import { playerEventReadings, throughEvent, type PlayerEventReading } from "./player-event";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const at = (hhmm: string) => new Date(`2026-11-28T${hhmm}:00Z`);
const PLAYER = 7;
const OTHER = 8;

interface Sample {
  time: string;
  /** The player's might and kills; null: the player is not in the alliance row. */
  player: [number, number] | null;
  /** The alliance has no row at this slot. */
  noRow?: boolean;
  /** The alliance row is a failed read, with the player's figures still in its arrays. */
  error?: boolean;
  /** The sample is still running. */
  running?: boolean;
}

interface EventOptions {
  visibility?: "standalone" | "admin";
  isTest?: boolean;
}

/** An event 10:00Z–11:00Z of alliance 1: Start and End with member rows, these samples with arrays. Every row
 * carries map places and a raw_json with blocked keys, which the read must never return. */
async function seed(
  samples: Sample[],
  start: [number, number],
  end: [number, number],
  { visibility = "standalone", isTest = false }: EventOptions = {},
) {
  const [ev] = await db
    .insert(events)
    .values({
      name: "Saturday Event 2026-11-28",
      eventAtUtc: at("10:30"),
      allianceIds: [1],
      beforeAt: at("10:00"),
      afterAt: at("11:00"),
      visibility,
      isTest,
    })
    .returning({ id: events.id });
  const eventId = (ev as { id: number }).id;
  const snap = async (phase: "before" | "sample" | "after", time: string, running = false) => {
    const [s] = await db
      .insert(snapshots)
      .values({
        eventId,
        phase,
        slotAt: phase === "sample" ? at(time) : null,
        startedAt: at(time),
        status: running ? "running" : "complete",
      })
      .returning({ id: snapshots.id });
    return (s as { id: number }).id;
  };
  const rawJson = { members: [{ uid: PLAYER, x: 1, y: 2, online: true, last_online_at: "t" }] };
  for (const [phase, time, [might, kills]] of [
    ["before", "10:00", start],
    ["after", "11:00", end],
  ] as const) {
    const [a] = await db
      .insert(allianceSnapshots)
      .values({
        snapshotId: await snap(phase, time),
        unionId: 1,
        source: "v1",
        isFresh: true,
        rawJson,
      })
      .returning({ id: allianceSnapshots.id });
    await db.insert(memberSnapshots).values({
      allianceSnapshotId: (a as { id: number }).id,
      uid: PLAYER,
      name: "Nana",
      power: might,
      kills,
    });
  }
  for (const s of samples) {
    const snapshotId = await snap("sample", s.time, s.running);
    if (s.noRow) continue;
    const members = s.player ? [OTHER, PLAYER] : [OTHER];
    await db.insert(allianceSnapshots).values({
      snapshotId,
      unionId: 1,
      source: "v1",
      isFresh: true,
      error: s.error ? "v1 503" : null,
      memberUids: members,
      memberNames: members.map(String),
      memberPower: s.player ? [999, s.player[0]] : [999],
      memberKills: s.player ? [999, s.player[1]] : [999],
      memberX: members.map(() => 5),
      memberY: members.map(() => 6),
    });
  }
  return eventId;
}

describe("playerEventReadings", () => {
  it("reads the player's might and kills at the Start, each sample by its uid's index, and the End", async () => {
    const id = await seed(
      [
        { time: "10:15", player: [100, 10] },
        { time: "10:30", player: [95, 40] },
      ],
      [100, 10],
      [95, 41],
    );
    const readings = await playerEventReadings(db, id, PLAYER);
    expect(
      readings?.map((r) => [r.kind, r.at.toISOString().slice(11, 16), r.might, r.kills]),
    ).toEqual([
      ["before", "10:00", 100, 10],
      ["sample", "10:15", 100, 10],
      ["sample", "10:30", 95, 40],
      ["after", "11:00", 95, 41],
    ]);
  });

  it("shows a slot with no alliance row, and one the player is absent from, as not read", async () => {
    const id = await seed(
      [
        { time: "10:15", player: null, noRow: true },
        { time: "10:30", player: null },
      ],
      [100, 10],
      [100, 10],
    );
    const readings = await playerEventReadings(db, id, PLAYER);
    expect(readings?.map((r) => [r.kind, r.read, r.might])).toEqual([
      ["before", true, 100],
      ["sample", false, null],
      ["sample", false, null],
      ["after", true, 100],
    ]);
  });

  it("is null for an admin-only event, though the player is in its Start and End", async () => {
    const id = await seed([], [100, 10], [100, 10], { visibility: "admin" });
    expect(await playerEventReadings(db, id, PLAYER)).toBeNull();
  });

  it("is null for a test event, though the player is in its Start and End", async () => {
    const id = await seed([], [100, 10], [100, 10], { isTest: true });
    expect(await playerEventReadings(db, id, PLAYER)).toBeNull();
  });

  it("shows a failed alliance row as not read, and leaves out a sample still running", async () => {
    const id = await seed(
      [
        { time: "10:15", player: [90, 20], error: true },
        { time: "10:30", player: [80, 30], running: true },
      ],
      [100, 10],
      [100, 10],
    );
    const readings = await playerEventReadings(db, id, PLAYER);
    expect(
      readings?.map((r) => [r.kind, r.at.toISOString().slice(11, 16), r.read, r.might]),
    ).toEqual([
      ["before", "10:00", true, 100],
      ["sample", "10:15", false, null],
      ["after", "11:00", true, 100],
    ]);
  });

  it("returns only the reading's own fields: no name, no map place, no raw_json key", async () => {
    const id = await seed([{ time: "10:15", player: [100, 10] }], [100, 10], [100, 10]);
    const readings = await playerEventReadings(db, id, PLAYER);
    for (const r of readings ?? [])
      expect(Object.keys(r).sort()).toEqual(["at", "isFresh", "kills", "kind", "might", "read"]);
    expect(findBlockedKeys(readings)).toEqual([]);
    const source = readFileSync(join(import.meta.dirname, "player-event.ts"), "utf8");
    expect(source).not.toMatch(/memberX|memberY|memberNames|rawJson|member_x|member_y|raw_json/);
  });

  it("is null for a player in neither the Start nor the End", async () => {
    const id = await seed([], [100, 10], [100, 10]);
    expect(await playerEventReadings(db, id, 12345)).toBeNull();
  });
});

const reading = (
  kind: PlayerEventReading["kind"],
  time: string,
  might: number | null,
  kills: number | null,
  { read = true, isFresh = true } = {},
): PlayerEventReading => ({ kind, at: at(time), read, isFresh, might, kills });

describe("throughEvent", () => {
  it("gives each reading its change since the previous fresh reading", () => {
    const lines = throughEvent([
      reading("before", "10:00", 100, 10),
      reading("sample", "10:15", 90, 30),
      reading("sample", "10:30", 80, 31, { isFresh: false }),
      reading("after", "11:00", 85, 35),
    ]);
    expect(
      lines.map((l) => (l.kind === "reading" ? [l.reading.dMight, l.reading.dKills] : l.kind)),
    ).toEqual([
      [null, null],
      [-10, 20],
      [null, null], // stale: shown with no change
      [-5, 5], // against 10:15, the last fresh reading
    ]);
  });

  it("folds a run of readings with no change, and a run not read, into one line each", () => {
    const lines = throughEvent([
      reading("before", "10:00", 100, 10),
      reading("sample", "10:15", 100, 10),
      reading("sample", "10:30", 100, 10),
      reading("sample", "10:45", 100, 10),
      reading("sample", "11:00", null, null, { read: false }),
      reading("sample", "11:15", null, null, { read: false }),
      reading("sample", "11:30", 95, 50),
      reading("after", "11:45", 95, 50),
    ]);
    expect(
      lines.map((l) =>
        l.kind === "reading"
          ? [l.reading.kind, l.reading.dMight, l.reading.dKills]
          : [l.kind, l.from.toISOString().slice(11, 16), l.to.toISOString().slice(11, 16), l.n],
      ),
    ).toEqual([
      ["before", null, null],
      ["still", "10:15", "10:45", 3],
      ["missing", "11:00", "11:15", 2],
      ["sample", -5, 40],
      ["after", 0, 0], // the End keeps its own line
    ]);
  });
});
