// Test-only (issue 922): events with a Start, samples and an End for the `/kills` and `/player` route tests.
// Every row also holds the private fields the collector stores, so a test can show they never come out.
// Invented names and ids only. 12:00Z is 10:00 ST.
import type { Db } from "@/lib/db";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "@/lib/schema";

export const at = (hhmm: string) => new Date(`2026-11-14T${hhmm}:00Z`);

/** [uid, name, kills, might] */
export type Member = [number, string, number | null, number];
/** "failed": the alliance's read failed there; left out: it has no row. */
export type Row = Member[] | "failed";

export interface Reading {
  phase: "before" | "sample" | "after";
  time: string;
  alliances: Record<number, Row>;
  running?: boolean;
}

const PRIVATE = { x: 4711, y: 4712, online: true, last_online_at: "SECRET", joined_at: "SECRET" };

export const TAGS: Record<number, [string, string]> = {
  1: ["OWL", "Night Owls"],
  2: ["FOX", "Quick Foxes"],
};

async function seedAlliance(db: Db, snapshotId: number, r: Reading, unionId: number, row: Row) {
  const roster = row === "failed" ? [] : row;
  const sample = r.phase === "sample";
  const [tag, name] = TAGS[unionId] ?? ["", ""];
  const [saved] = await db
    .insert(allianceSnapshots)
    .values({
      snapshotId,
      unionId,
      tag,
      name,
      source: "v1",
      isFresh: row !== "failed",
      error: row === "failed" ? "v1 503" : null,
      rawJson: { members: roster.map(([uid]) => ({ uid, ...PRIVATE })) },
      ...(sample && {
        memberUids: roster.map((m) => m[0]),
        memberNames: roster.map((m) => m[1]),
        memberKills: roster.map((m) => m[2] ?? 0),
        memberPower: roster.map((m) => m[3]),
        memberX: roster.map(() => PRIVATE.x),
        memberY: roster.map(() => PRIVATE.y),
      }),
    })
    .returning({ id: allianceSnapshots.id });
  if (sample || !saved || roster.length === 0) return;
  await db.insert(memberSnapshots).values(
    roster.map(([uid, member, kills, power]) => ({
      allianceSnapshotId: saved.id,
      uid,
      name: member,
      kills,
      power,
    })),
  );
}

/** An event of Saturday 2026-11-14, 10:00 to 14:00 ST, with these readings; its id. */
export async function seedEvent(
  db: Db,
  readings: readonly Reading[],
  event: Partial<typeof events.$inferInsert> = {},
): Promise<number> {
  const [saved] = await db
    .insert(events)
    .values({
      name: "Saturday Event 2026-11-14",
      eventAtUtc: at("14:00"),
      allianceIds: [1, 2],
      beforeAt: at("12:00"),
      afterAt: at("16:00"),
      ...event,
    })
    .returning({ id: events.id });
  const eventId = saved?.id ?? 0;
  for (const r of readings) {
    const [snap] = await db
      .insert(snapshots)
      .values({
        eventId,
        phase: r.phase,
        slotAt: r.phase === "sample" ? at(r.time) : null,
        startedAt: at(r.time),
        status: r.running ? "running" : "complete",
      })
      .returning({ id: snapshots.id });
    for (const [unionId, row] of Object.entries(r.alliances))
      await seedAlliance(db, snap?.id ?? 0, r, Number(unionId), row);
  }
  return eventId;
}

/** Ann and Bo of OWL and Cy of FOX at 10:00 (Start), 12:00, 13:00, 14:00 and 14:00 (End) ST. */
export const START: Reading = {
  phase: "before",
  time: "12:00",
  alliances: {
    1: [
      [10, "Ann", 1_000, 5_000_000],
      [11, "Bo", 2_000, 6_000_000],
    ],
    2: [[20, "Cy", 500, 7_000_000]],
  },
};
export const NOON: Reading = {
  phase: "sample",
  time: "14:00",
  alliances: {
    1: [
      [10, "Ann", 1_500, 4_900_000],
      [11, "Bo", 2_000, 6_000_000],
    ],
    2: [[20, "Cy", 900, 7_000_000]],
  },
};
export const ONE: Reading = {
  phase: "sample",
  time: "15:00",
  alliances: {
    1: [
      [10, "Ann", 40_300, 3_000_000],
      [11, "Bo", 2_100, 6_000_000],
    ],
    2: [[20, "Cy", 12_900, 7_000_000]],
  },
};
export const END: Reading = {
  phase: "after",
  time: "16:00",
  alliances: {
    1: [
      [10, "Ann", 40_800, 3_000_000],
      [11, "Bo", 2_150, 6_000_000],
    ],
    2: [[20, "Cy", 13_000, 7_000_000]],
  },
};
