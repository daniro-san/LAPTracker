// The database setup of the officers' KvK map tests: two workspaces, scheduled events, and their Starts,
// Ends and samples, each with its run's times and the alliance's own. Against a real Postgres (PGlite).
// Invented names and places only.
import { beforeAll, beforeEach } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { readingTimes } from "../repo/event-readings";
import { allianceSnapshots, events, memberSnapshots, snapshots, workspaces } from "../schema";
import type { WorkspaceAccess } from "./access";
import { kvkMapView } from "./kvk-map";
import { readingsOf, versionOf } from "./kvk-map-through";

export const OURS = 900_001;
export const THEIRS = 900_002;
/** KvK on Saturday 2026-11-21: Start 10:00, the war 12:00, End 14:00 (ST is UTC here). */
const DAY = "2026-11-21";
export const at = (time: string, day = DAY) => new Date(`${day}T${time}:00.000Z`);
export const slot = (time: string) => at(time).toISOString();
export const CFG = { zone: "UTC", windowMin: 45, everyMin: 15 };

/** The database under test, opened by `useKvkDb`. */
export let db: Db;
export const ids = { ours: 0, theirs: 0 };
export const access = () => ({ workspaceId: ids.ours, unionId: OURS }) as WorkspaceAccess;

/** Opens the database once and starts each test with the two workspaces. */
export function useKvkDb() {
  beforeAll(async () => {
    db = await openTestDb();
  });
  beforeEach(async () => {
    await truncateAll(db);
    const rows = await db
      .insert(workspaces)
      .values([
        { unionId: OURS, slug: "alpha", discordGuildId: "1", leaderRoleIds: ["2"] },
        { unionId: THEIRS, slug: "bravo", discordGuildId: "3", leaderRoleIds: ["4"] },
      ])
      .returning({ id: workspaces.id });
    ids.ours = rows[0]?.id ?? 0;
    ids.theirs = rows[1]?.id ?? 0;
  });
}

type Row = Partial<typeof allianceSnapshots.$inferInsert>;

/** A scheduled event on `day` with no reading yet; `o` varies it. */
export async function event(day = DAY, o: Partial<typeof events.$inferInsert> = {}) {
  const [row] = await db
    .insert(events)
    .values({
      name: `Saturday Event ${day}`,
      eventAtUtc: at("12:00", day),
      allianceIds: [OURS, THEIRS],
      beforeAt: at("10:00", day),
      afterAt: at("14:00", day),
      ...o,
    })
    .returning({ id: events.id });
  return row?.id ?? 0;
}

/** A Start or End of `eventId`: our members 1 and 2 at (400, 600) plus their uid. */
export async function phase(
  eventId: number,
  kind: "before" | "after",
  startedAt: Date,
  o: { status?: "complete" | "failed" | "running"; row?: Row } = {},
) {
  const [snap] = await db
    .insert(snapshots)
    .values({
      eventId,
      phase: kind,
      startedAt,
      finishedAt: startedAt,
      status: o.status ?? "complete",
    })
    .returning({ id: snapshots.id });
  const [row] = await db
    .insert(allianceSnapshots)
    .values({
      snapshotId: snap?.id ?? 0,
      unionId: OURS,
      source: "v1",
      isFresh: true,
      sourceUpdatedAt: startedAt,
      rawJson: { members: [1, 2].map((uid) => ({ uid, x: 400 + uid, y: 600 + uid, online: 1 })) },
      ...o.row,
    })
    .returning({ id: allianceSnapshots.id });
  await db.insert(memberSnapshots).values(
    [1, 2].map((uid) => ({
      allianceSnapshotId: row?.id ?? 0,
      uid,
      name: `Invented ${uid}`,
      kills: kind === "before" ? 100 : 200,
    })),
  );
}

/** A sample with one row per alliance, its members in the order given; `row` varies them. */
export async function sample(
  eventId: number,
  time: string,
  rows: [number, number[]][],
  row: Row = {},
  finishedAt: Date | null = at(time),
) {
  const [snap] = await db
    .insert(snapshots)
    .values({
      eventId,
      phase: "sample",
      slotAt: at(time),
      startedAt: at(time),
      finishedAt,
      status: "complete",
    })
    .returning({ id: snapshots.id });
  for (const [unionId, uids] of rows)
    await db.insert(allianceSnapshots).values({
      snapshotId: snap?.id ?? 0,
      unionId,
      source: "v1",
      isFresh: true,
      memberUids: uids,
      memberNames: uids.map((uid) => `Invented ${uid}`),
      memberPower: uids.map(() => 1),
      memberKills: uids.map((uid) => 100 + uid * 10),
      memberX: uids.map((uid) => 500 + uid),
      memberY: uids.map((uid) => 700 + uid),
      sourceUpdatedAt: at(time),
      ...row,
    });
}

export const started = async (day = DAY, o: Partial<typeof events.$inferInsert> = {}) => {
  const id = await event(day, o);
  await phase(id, "before", at("10:00", day));
  return id;
};
export const view = (now: Date, asked?: { event: number | null; reading: string | null }) =>
  kvkMapView(db, access(), now, CFG, asked);
/** What an open map asks one member's timeline with. */
export async function timeline(eventId: number, uid: number) {
  const list = readingsOf(await readingTimes(db, OURS, eventId), null);
  return { event: eventId, uid, version: versionOf(list?.readings ?? []) };
}
export const LATER = at("12:00", "2026-11-30");
