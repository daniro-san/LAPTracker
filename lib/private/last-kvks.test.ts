// The KvK debrief's Last KvKs strip (issue 1031): one row per KvK, never an Origin of the Curse, the side as
// the owner set it (blank stays blank), D173's kills gained (unknown is never 0, none while paused), the
// might change and the rows' tracker times; alliance figures only, no member. PGlite, invented values only.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { foughtRow } from "./kvk-debrief-card";
import { killsReader, lastKvks } from "./last-kvks";

const OURS = 900_011;
const HOUR = 3_600_000;

type Member = { uid: number; kills: [number | null, number | null]; power: [number, number] };

/** A public scheduled event at `day` 14:00 UTC with our Start and End, tracker times a minute off the hour. */
async function event(
  db: Db,
  day: string,
  members: Member[],
  fought: Partial<typeof events.$inferInsert> = {},
) {
  const at = new Date(`${day}T14:00:00Z`);
  const [row] = await db
    .insert(events)
    .values({
      name: `Saturday Event ${day}`,
      eventAtUtc: at,
      allianceIds: [OURS],
      beforeAt: new Date(at.getTime() - 2 * HOUR),
      afterAt: new Date(at.getTime() + 2 * HOUR),
      ...fought,
    })
    .returning({ id: events.id });
  for (const [i, phase] of (["before", "after"] as const).entries()) {
    const [snap] = await db
      .insert(snapshots)
      .values({ eventId: row?.id ?? 0, phase, startedAt: at, status: "complete" })
      .returning({ id: snapshots.id });
    const [alliance] = await db
      .insert(allianceSnapshots)
      .values({
        snapshotId: snap?.id ?? 0,
        unionId: OURS,
        source: "v1",
        isFresh: true,
        sourceUpdatedAt: new Date(at.getTime() + (i * 4 - 2) * HOUR + 60_000),
      })
      .returning({ id: allianceSnapshots.id });
    await db.insert(memberSnapshots).values(
      members.map((m) => ({
        allianceSnapshotId: alliance?.id ?? 0,
        uid: m.uid,
        name: `Invented ${m.uid}`,
        kills: m.kills[i],
        power: m.power[i],
      })),
    );
  }
}

describe("lastKvks", () => {
  let db: Db;
  const upTo = new Date("2026-12-12T14:00:00Z");
  const rows = (paused = false) =>
    lastKvks(db, OURS, upTo, { zone: "UTC", read: killsReader(db, paused) });

  beforeAll(async () => {
    db = await openTestDb();
  });
  beforeEach(async () => {
    await truncateAll(db);
    // This KvK: an attack on server 324. Invented 2 gained nothing; nobody is named in the strip.
    await event(
      db,
      "2026-12-12",
      [
        { uid: 1, kills: [100, 400], power: [1000, 700] },
        { uid: 2, kills: [100, 100], power: [1000, 950] },
      ],
      { side: "attack", foughtOnServer: 324 },
    );
    // An Origin of the Curse week (#806): never a row, whatever it gained.
    await event(db, "2026-12-05", [{ uid: 1, kills: [0, 9_000], power: [1000, 1000] }]);
    // The side was never set, and the End listed nobody's kills.
    await event(db, "2026-11-28", [
      { uid: 1, kills: [100, null], power: [1000, 900] },
      { uid: 2, kills: [100, null], power: [1000, 800] },
    ]);
    await event(db, "2026-11-21", [{ uid: 1, kills: [100, 150], power: [1000, 1100] }], {
      side: "defence",
    });
  });

  it("gives one row per KvK, newest first, with the side as set and D173's figures and tracker times", async () => {
    const [now, blank, defence, ...more] = await rows();
    expect(more).toEqual([]);
    expect(now).toMatchObject({
      day: "2026-12-12",
      fought: { side: "attack", server: 324 },
      kills: 300,
      gainers: 1,
      members: 2,
      might: -350,
      tracker: {
        from: Date.parse("2026-12-12T12:01:00Z"),
        to: Date.parse("2026-12-12T16:01:00Z"),
      },
    });
    // A blank side stays blank: nothing is worked out from the readings (D174).
    expect(blank?.fought).toEqual({ side: null, server: null });
    expect(defence).toMatchObject({ day: "2026-11-21", fought: { side: "defence" }, kills: 50 });
  });

  it("says each row's side in the officer's language, a blank one as not set, and the server when only the server is set", async () => {
    const blank = (await rows())[1];
    expect(blank && foughtRow(blank, { t: WORKSPACE_DICTIONARIES.en })).toBe("Side not set");
    await db
      .update(events)
      .set({ foughtOnServer: 326 })
      .where(eq(events.eventAtUtc, new Date("2026-11-28T14:00:00Z")));
    const said = await rows();
    expect(
      (["en", "pt-BR", "fr", "ru"] as const).map((l) =>
        said.map((k) => foughtRow(k, { t: WORKSPACE_DICTIONARIES[l] })),
      ),
    ).toEqual([
      ["Attack on server 324", "Side not set, server 326", "Defence at home"],
      ["Ataque no servidor 324", "Lado não definido, servidor 326", "Defesa em casa"],
      ["Attaque sur le serveur 324", "Camp non défini, serveur 326", "Défense à domicile"],
      ["Атака на сервере 324", "Сторона не задана, сервер 326", "Оборона дома"],
    ]);
  });

  it("keeps an unknown kills gain unknown, never 0, and its might change", async () => {
    const blank = (await rows())[1];
    expect(blank).toMatchObject({ day: "2026-11-28", kills: null, gainers: null, members: null });
    expect(blank?.might).toBe(-300);
  });

  it("shows no kills gained while D173's gains are paused, and keeps the might", async () => {
    const [now] = await rows(true);
    expect(now).toMatchObject({ kills: null, gainers: null, members: null, might: -350 });
    expect(now?.tracker).not.toBeNull();
  });

  it("holds alliance figures only: no member's uid, name or figure (D75)", async () => {
    for (const row of await rows())
      expect(Object.keys(row).sort()).toEqual(
        [
          "at",
          "day",
          "eventId",
          "fought",
          "gainers",
          "kills",
          "members",
          "might",
          "tracker",
        ].sort(),
      );
  });
});
