// The lead to the KvK debrief on Home and Insights (issue 912): the debrief's own Thanks figures (D173) for
// 7 server days from the KvK, and no figure, never 0, while the gains are paused. Against a real Postgres
// (PGlite). Invented names only.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { TEST_ENV } from "../app-context.test-helpers";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import type { WorkspaceAccess } from "./access";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { kvkDebriefLead, kvkDebriefView } from "./kvk-debrief";
import { thanksLine } from "./kvk-debrief-card";

const OURS = 900_001;
/** Saturday 2026-11-21 is a KvK (ST is UTC here). */
const AT = new Date("2026-11-21T14:00:00Z");
const NOW = new Date("2026-11-23T12:00:00Z");
const CFG = { ...TEST_ENV, SERVER_TZ: "UTC" };
/** uid → kills at the Start and the End: Invented 2 gained nothing. */
const KILLS = [
  [1, 100, 130],
  [2, 100, 100],
  [3, 100, 110],
] as const;
const access = {
  workspaceId: 1,
  unionId: OURS,
  features: { on: new Set() },
} as unknown as WorkspaceAccess;

describe("kvkDebriefLead", () => {
  let db: Db;
  const lead = (now: Date, paused = false) =>
    kvkDebriefLead(db, access, now, { zone: CFG.SERVER_TZ, paused });
  beforeAll(async () => {
    db = await openTestDb();
  });
  beforeEach(async () => {
    await truncateAll(db);
    const [event] = await db
      .insert(events)
      .values({
        name: "Saturday Event",
        eventAtUtc: AT,
        allianceIds: [OURS],
        beforeAt: new Date(AT.getTime() - 2 * 3_600_000),
        afterAt: new Date(AT.getTime() + 2 * 3_600_000),
      })
      .returning({ id: events.id });
    for (const [i, phase] of (["before", "after"] as const).entries()) {
      const run = AT.getTime() + (i * 2 - 1) * 3_600_000;
      const [snap] = await db
        .insert(snapshots)
        .values({ eventId: event?.id ?? 0, phase, startedAt: new Date(run), status: "complete" })
        .returning({ id: snapshots.id });
      const [alliance] = await db
        .insert(allianceSnapshots)
        .values({
          snapshotId: snap?.id ?? 0,
          unionId: OURS,
          source: "v1",
          isFresh: true,
          sourceUpdatedAt: new Date(run - 60_000),
          rawJson: { members: [] },
        })
        .returning({ id: allianceSnapshots.id });
      await db.insert(memberSnapshots).values(
        KILLS.map(([uid, ...kills]) => ({
          allianceSnapshotId: alliance?.id ?? 0,
          uid,
          name: `Invented ${uid}`,
          kills: kills[i],
          power: 1000,
        })),
      );
    }
  });

  it("gives the debrief's own Thanks figures from the KvK's day to the Friday after it", async () => {
    const d = await kvkDebriefView(db, access, NOW, { cfg: CFG, matchup: false });
    const figures = { day: "2026-11-21", counted: 3, gainers: 2, gained: 40 };
    expect(d).toMatchObject(figures);
    expect(await lead(NOW)).toEqual(figures);
    expect(await lead(new Date("2026-11-27T23:59:00Z"))).toEqual(figures);
    // The next Saturday no longer leads there.
    expect(await lead(new Date("2026-11-28T00:00:00Z"))).toBeNull();
  });

  it("gives no figure, never 0, while D173's gains are paused", async () => {
    const paused = await lead(NOW, true);
    expect(paused).toEqual({ day: "2026-11-21", counted: null, gainers: null, gained: null });
    const t = WORKSPACE_DICTIONARIES.en;
    expect(paused && thanksLine(paused, { t, language: "en" })).toBe(
      "No kills gained are known for this KvK.",
    );
  });
});
