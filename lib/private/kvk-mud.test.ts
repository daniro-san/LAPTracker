// Fighting in the mud (issue 1005, D163 amendment 2026-11-29): the rule on invented rows, then the read on a
// real Postgres (PGlite) with invented player reads: any server counts, only the own alliance's reads, only
// rows inside the war.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { CASTLE_ZONE, MUD_TILES } from "../../config/kvk-map";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { events } from "../schema";
import { playerReads } from "../schema-squads";
import { inTheMud, kvkMudOf, kvkMudView, type PlaceRow } from "./kvk-mud";

/** The war: 12:00 to 14:00, eight 15-minute readings. */
const FROM = new Date("2026-11-21T12:00:00Z");
const TO = new Date("2026-11-21T14:00:00Z");
const at = (hhmm: string) => new Date(`2026-11-21T${hhmm}Z`);
const IN = { x: 500, y: 500 };
const OUT = { x: 100, y: 100 };
const row = (uid: number, hhmm: string, p: { x: number; y: number }): PlaceRow => ({
  uid,
  at: at(hhmm),
  ...p,
});

describe("inTheMud", () => {
  it("counts a city exactly D tiles from a point and not one at D + 1, on either axis", () => {
    expect(inTheMud({ x: 500 + MUD_TILES + 9, y: 500 })).toBe(true); // D from the east turret (509)
    expect(inTheMud({ x: 500 + MUD_TILES + 10, y: 500 })).toBe(false);
    expect(inTheMud({ x: 500, y: 491 - MUD_TILES })).toBe(true); // D below the south and east turrets
    expect(inTheMud({ x: 500, y: 490 - MUD_TILES })).toBe(false);
  });

  it("counts each turret on its own, outward from the castle, and the castle's own edge", () => {
    // The owner's points (issue 1005), written out here so a point missing from CASTLE_ZONE fails. D out
    // diagonally from a turret is more than D from every other point.
    const turrets = [
      [491, 491],
      [491, 509],
      [509, 509],
      [509, 491],
    ] as const;
    for (const [x, y] of turrets) {
      const [dx, dy] = [Math.sign(x - 500), Math.sign(y - 500)];
      const at = (n: number) => ({ x: x + dx * n, y: y + dy * n });
      expect(inTheMud(at(MUD_TILES)), `${x},${y}`).toBe(true);
      expect(inTheMud(at(MUD_TILES + 1)), `${x},${y}`).toBe(false);
    }
    // The turrets stand 9 tiles from the castle, so at D 30 the castle's square lies inside theirs.
    expect(inTheMud({ x: 500, y: 500 })).toBe(true);
    expect(inTheMud({ x: 500 - MUD_TILES, y: 500 + MUD_TILES })).toBe(true);
    expect(CASTLE_ZONE[0]).toMatchObject({ x: 500, y: 500 });
  });
});

describe("kvkMudOf", () => {
  const uids = new Set([1, 2, 3]);

  it("puts rows in their 15-minute reading and lets the newest row of a reading decide", () => {
    const m = kvkMudOf(
      [
        row(1, "12:01:00", IN),
        row(1, "12:14:00", OUT), // newest of 12:00: out
        row(1, "12:16:00", OUT),
        row(1, "12:29:59", IN), // newest of 12:15: in
      ],
      uids,
      FROM,
      TO,
    );
    expect(m.slots).toBe(8);
    expect(m.members.get(1)).toEqual({ n: 1, notSeen: 6 });
    expect(m.readings.slice(0, 3)).toEqual([
      { at: at("12:00:00"), inMud: 0, seen: 1 },
      { at: at("12:15:00"), inMud: 1, seen: 1 },
      { at: at("12:30:00"), inMud: 0, seen: 0 },
    ]);
  });

  it("keeps a member with no row at all out (no data), apart from one seen and never in the mud", () => {
    const m = kvkMudOf([row(2, "13:00:00", OUT)], uids, FROM, TO);
    expect(m.members.get(2)).toEqual({ n: 0, notSeen: 7 });
    expect(m.members.has(3)).toBe(false);
    expect(m.readings.map((r) => r.seen)).toEqual([0, 0, 0, 0, 1, 0, 0, 0]);
  });

  it("counts a row at the war's start and leaves out one at its end, one before it and other uids", () => {
    const m = kvkMudOf(
      [
        row(1, "12:00:00", IN),
        row(1, "11:59:59", IN),
        row(1, "14:00:00", IN),
        row(1, "13:59:59", IN),
        row(9, "12:30:00", IN),
      ],
      uids,
      FROM,
      TO,
    );
    expect(m.members.get(1)).toEqual({ n: 2, notSeen: 6 });
    expect(m.members.has(9)).toBe(false);
    expect(m.readings.map((r) => r.inMud)).toEqual([1, 0, 0, 0, 0, 0, 0, 1]);
  });
});

describe("kvkMudView", () => {
  let db: Db;
  let eventId = 0;
  const OURS = 900_001;
  const OTHER = 900_002;
  const history = (rows: { t: string; x: unknown; y: unknown; sid: number }[]) => ({
    uid: 1,
    history: rows.map((r) => ({
      observed_at: at(r.t).getTime() / 1000,
      x: r.x,
      y: r.y,
      sid: r.sid,
    })),
  });
  beforeAll(async () => {
    db = await openTestDb();
  });
  beforeEach(async () => {
    await truncateAll(db);
    const [e] = await db
      .insert(events)
      .values({
        name: "Saturday Event",
        eventAtUtc: FROM,
        allianceIds: [OURS],
        beforeAt: at("10:00:00"),
        // An End scheduled after the war: the war still ends KVK_WAR_MIN after its start.
        afterAt: at("16:15:00"),
      })
      .returning({ id: events.id });
    eventId = e?.id ?? 0;
  });

  it("ends the war 2 hours after its start, counts a row on another server, reads only the own alliance's reads, and skips rows without a place", async () => {
    await db.insert(playerReads).values([
      {
        unionId: OURS,
        uid: 1,
        readAt: at("21:30:00"),
        rawJson: history([
          { t: "12:05:00", x: 509, y: 509, sid: 325 }, // at home: defence
          { t: "12:20:00", x: 491, y: 509, sid: 328 }, // the opponent's server: attack
          { t: "12:35:00", x: null, y: 500, sid: 328 }, // no place: not seen
          { t: "09:00:00", x: 500, y: 500, sid: 325 }, // before the war
          { t: "14:30:00", x: 500, y: 500, sid: 325 }, // after the war, before the End
        ]),
      },
      // The same uid read under another alliance's workspace: never ours.
      {
        unionId: OTHER,
        uid: 1,
        readAt: at("21:30:00"),
        rawJson: history([{ t: "13:05:00", x: 500, y: 500, sid: 325 }]),
      },
      // A read made before the war cannot hold its rows.
      {
        unionId: OURS,
        uid: 1,
        readAt: at("11:00:00"),
        rawJson: history([{ t: "13:20:00", x: 500, y: 500, sid: 325 }]),
      },
    ]);
    const m = await kvkMudView(db, OURS, eventId, [1, 2]);
    expect(m?.slots).toBe(8);
    expect(m?.members.get(1)).toEqual({ n: 2, notSeen: 6 });
    expect(m?.members.has(2)).toBe(false);
    expect(m?.readings.map((r) => r.seen)).toEqual([1, 1, 0, 0, 0, 0, 0, 0]);
  });
});
