// Fighting in the mud (issue 1005, D163 amendment 2026-11-29): the rule on invented rows, then the read on a
// real Postgres (PGlite) with invented player reads: any server counts, only the own alliance's reads, only
// rows inside the event (12:00–16:00 ST), however late its End.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { CASTLE_ZONE, MUD_TILES } from "../../config/kvk-map";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { events } from "../schema";
import { playerReads } from "../schema-squads";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { eventSlots, inTheMud, kvkMudOf, kvkMudView, mudLine, type PlaceRow } from "./kvk-mud";

/** The event: 12:00 to 16:00, sixteen 15-minute readings. */
const FROM = new Date("2026-11-21T12:00:00Z");
const TO = new Date("2026-11-21T16:00:00Z");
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
  /** uid's rows at each listed reading of the event (minute 2 of it), in or out of the mud. */
  const rowsOf = (uid: number, from: string, to: string, p: { x: number; y: number }) =>
    eventSlots(at(`${from}:00`), at(`${to}:00`)).map((t) => ({
      uid,
      at: new Date(t + 120_000),
      ...p,
    }));
  const mud = (rows: PlaceRow[]) => kvkMudOf(rows, uids, FROM, TO);

  it("puts rows in their 15-minute reading and lets the newest row of a reading decide", () => {
    const m = mud([
      row(1, "12:01:00", IN),
      row(1, "12:14:00", OUT), // newest of 12:00: out
      row(1, "12:16:00", OUT),
      row(1, "12:29:59", IN), // newest of 12:15: in
      row(2, "12:05:00", IN),
    ]);
    expect(m.readings).toHaveLength(16);
    expect(m.fights).toBe(2);
    expect(m.members.get(1)).toEqual({ n: 1, notSeen: 0 });
    expect(m.readings.slice(0, 3)).toEqual([
      { at: at("12:00:00"), inMud: 1, seen: 2, fight: true },
      { at: at("12:15:00"), inMud: 1, seen: 1, fight: true },
      { at: at("12:30:00"), inMud: 0, seen: 0, fight: false },
    ]);
  });

  it("counts a 30-minute fight only at its 2 readings: members who left once it ended lose nothing", () => {
    const m = mud([
      ...rowsOf(1, "12:00", "12:30", IN),
      ...rowsOf(1, "12:30", "16:00", OUT), // went home after the fight
      row(2, "12:05:00", IN), // not seen at 12:15
      ...rowsOf(2, "13:00", "13:30", OUT),
    ]);
    expect(m.fights).toBe(2);
    expect(m.readings.map((r) => r.fight)).toEqual([true, true, ...Array<boolean>(14).fill(false)]);
    expect(m.members.get(1)).toEqual({ n: 2, notSeen: 0 });
    expect(m.members.get(2)).toEqual({ n: 1, notSeen: 1 });
    expect(m.members.has(3)).toBe(false); // no row at all: no data
  });

  it("counts a 2-hour fight at its 8 readings", () => {
    const m = mud([...rowsOf(1, "12:00", "14:00", IN), ...rowsOf(1, "14:00", "16:00", OUT)]);
    expect(m.fights).toBe(8);
    expect(m.members.get(1)).toEqual({ n: 8, notSeen: 0 });
  });

  it("makes a reading after the fight a fight reading when a member is still in the mud there", () => {
    const m = mud([
      ...rowsOf(1, "12:00", "12:30", IN),
      ...rowsOf(1, "12:30", "16:00", OUT),
      row(2, "15:05:00", IN), // still in the mud at 15:00
    ]);
    expect(m.fights).toBe(3);
    expect(m.readings[12]).toEqual({ at: at("15:00:00"), inMud: 1, seen: 2, fight: true });
    expect(m.members.get(1)).toEqual({ n: 2, notSeen: 0 });
    expect(m.members.get(2)).toEqual({ n: 1, notSeen: 2 });
  });

  it("sees no fight when nobody is in the mud: M is 0, never a count against anyone", () => {
    const m = mud(rowsOf(1, "12:00", "16:00", OUT));
    expect(m.fights).toBe(0);
    expect(m.members.get(1)).toEqual({ n: 0, notSeen: 0 });
  });

  it("counts a row at the event's start and leaves out one at its end, one before it and other uids", () => {
    const m = mud([
      row(1, "12:00:00", IN),
      row(1, "11:59:59", IN),
      row(1, "16:00:00", IN),
      row(1, "15:59:59", IN),
      row(9, "12:30:00", IN),
    ]);
    expect(m.fights).toBe(2);
    expect(m.members.get(1)).toEqual({ n: 2, notSeen: 0 });
    expect(m.members.has(9)).toBe(false);
    expect(m.readings.map((r) => r.inMud)).toEqual([1, ...Array<number>(14).fill(0), 1]);
  });
});

describe("mudLine", () => {
  it("says no data with no row, no fight with no fight reading, and N of M otherwise", () => {
    const t = WORKSPACE_DICTIONARIES.en;
    expect(mudLine(null, 2, t)).toBe("Fighting in the mud: no data");
    expect(mudLine({ n: 0, notSeen: 0 }, 0, t)).toBe("Fighting in the mud: no fight seen");
    expect(mudLine({ n: 1, notSeen: 1 }, 2, t)).toBe(
      "Fighting in the mud at 1 of 2 fight readings · Not seen 1",
    );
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
        // An End scheduled after the event: the event still ends KVK_EVENT_MIN after its start.
        afterAt: at("16:15:00"),
      })
      .returning({ id: events.id });
    eventId = e?.id ?? 0;
  });

  it("ends the event 4 hours after its start, counts a row on another server, reads only the own alliance's reads, and skips rows without a place", async () => {
    await db.insert(playerReads).values([
      {
        unionId: OURS,
        uid: 1,
        readAt: at("21:30:00"),
        rawJson: history([
          { t: "12:05:00", x: 509, y: 509, sid: 325 }, // at home: defence
          { t: "12:20:00", x: 491, y: 509, sid: 328 }, // the opponent's server: attack
          { t: "12:35:00", x: null, y: 500, sid: 328 }, // no place: not seen
          { t: "09:00:00", x: 500, y: 500, sid: 325 }, // before the event
          { t: "16:05:00", x: 500, y: 500, sid: 325 }, // after the event, before the End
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
    expect(m?.readings).toHaveLength(16);
    expect(m?.fights).toBe(2);
    expect(m?.members.get(1)).toEqual({ n: 2, notSeen: 0 });
    expect(m?.members.has(2)).toBe(false);
    expect(m?.readings.map((r) => r.seen)).toEqual([1, 1, ...Array<number>(14).fill(0)]);
  });
});
