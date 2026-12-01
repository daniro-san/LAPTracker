// Fighting in the mud (issue 1005, D163 amendment 2026-11-29): the rule on invented rows, then the read on a
// real Postgres (PGlite) with invented player reads: any server counts, only the own alliance's reads, only
// rows inside the event (12:00–16:00 ST), however late its End.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { MUD } from "../../config/kvk-map";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { mudWords } from "../kvk-mud";
import { findBlockedKeys } from "../queries/blocked-keys";
import { events } from "../schema";
import { playerReads } from "../schema-squads";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { mudWordsOf } from "./kvk-map-words";
import {
  eventSlots,
  inTheMud,
  kvkMudOf,
  kvkMudView,
  memberHistory,
  mudLine,
  mudPlacesAt,
  mudPlacesOf,
  trailOf,
  type PlaceRow,
  type ServerPlaceRow,
} from "./kvk-mud";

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
  it("counts the Royal City's square, 450 to 550 on both axes, edges included (owner, 2026-11-30)", () => {
    // Written out, so a change to MUD fails here.
    expect(MUD).toEqual({ lo: 450, hi: 550 });
    for (const v of [450, 550]) {
      expect(inTheMud({ x: v, y: 500 }), `x ${v}`).toBe(true);
      expect(inTheMud({ x: 500, y: v }), `y ${v}`).toBe(true);
    }
    for (const v of [449, 551]) {
      expect(inTheMud({ x: v, y: 500 }), `x ${v}`).toBe(false);
      expect(inTheMud({ x: 500, y: v }), `y ${v}`).toBe(false);
    }
    // Corners count; one tile out on either axis does not. The castle stands inside.
    expect(inTheMud({ x: 450, y: 550 })).toBe(true);
    expect(inTheMud({ x: 449, y: 550 })).toBe(false);
    expect(inTheMud({ x: 500, y: 500 })).toBe(true);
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
    expect(m.members.get(1)).toMatchObject({ n: 1, notSeen: 0 });
    expect(m.readings.slice(0, 3)).toMatchObject([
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
    expect(m.members.get(1)).toMatchObject({ n: 2, notSeen: 0 });
    expect(m.members.get(2)).toMatchObject({ n: 1, notSeen: 1 });
    expect(m.members.has(3)).toBe(false); // no row at all: no data
  });

  it("counts a 2-hour fight at its 8 readings", () => {
    const m = mud([...rowsOf(1, "12:00", "14:00", IN), ...rowsOf(1, "14:00", "16:00", OUT)]);
    expect(m.fights).toBe(8);
    expect(m.members.get(1)).toMatchObject({ n: 8, notSeen: 0 });
  });

  it("makes a reading after the fight a fight reading when a member is still in the mud there", () => {
    const m = mud([
      ...rowsOf(1, "12:00", "12:30", IN),
      ...rowsOf(1, "12:30", "16:00", OUT),
      row(2, "15:05:00", IN), // still in the mud at 15:00
    ]);
    expect(m.fights).toBe(3);
    expect(m.readings[12]).toMatchObject({ at: at("15:00:00"), inMud: 1, seen: 2, fight: true });
    expect(m.members.get(1)).toMatchObject({ n: 2, notSeen: 0 });
    expect(m.members.get(2)).toMatchObject({ n: 1, notSeen: 2 });
  });

  it("sees no fight when nobody is in the mud: M is 0, never a count against anyone", () => {
    const m = mud(rowsOf(1, "12:00", "16:00", OUT));
    expect(m.fights).toBe(0);
    expect(m.members.get(1)).toMatchObject({ n: 0, notSeen: 0 });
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
    expect(m.members.get(1)).toMatchObject({ n: 2, notSeen: 0 });
    expect(m.members.has(9)).toBe(false);
    expect(m.readings.map((r) => r.inMud)).toEqual([1, ...Array<number>(14).fill(0), 1]);
  });
});

describe("mudLine", () => {
  it("says no data with no row, no fight with no fight reading, and N of M otherwise", () => {
    const t = WORKSPACE_DICTIONARIES.en;
    expect(mudLine(null, 2, t)).toBe("Fighting in the mud: no data");
    expect(mudLine({ n: 0, notSeen: 0, places: {} }, 0, t)).toBe(
      "Fighting in the mud: no fight seen",
    );
    expect(mudLine({ n: 1, notSeen: 1, places: {} }, 2, t)).toBe(
      "Fighting in the mud at 1 of 2 fight readings · Not seen 1",
    );
  });
});

describe("a member on the desk map (issue 1044)", () => {
  it("says In the mud on the square, and how many tiles outside it, by the same rule", () => {
    const words = mudWordsOf(WORKSPACE_DICTIONARIES.en, "en");
    const east = MUD.hi;
    expect(mudWords({ x: east, y: 500 }, words)).toBe("In the mud");
    expect(inTheMud({ x: east, y: 500 })).toBe(true);
    expect(mudWords({ x: east + 1, y: 500 }, words)).toBe("1 tile from the mud");
    expect(inTheMud({ x: east + 1, y: 500 })).toBe(false);
    // The larger of the X and Y distances to the square: 450 − 100 = 350.
    expect(mudWords({ x: 100, y: 300 }, words)).toBe("350 tiles from the mud");
  });

  it("draws the trail through each sample's newest row in its 15 minutes, with no point at a Start, an End or a sample with no row", () => {
    const readings = [
      { kind: "start", dueAt: at("11:45:00") },
      { kind: "sample", dueAt: at("12:00:00") },
      { kind: "sample", dueAt: at("12:15:00") },
      { kind: "sample", dueAt: at("12:30:00") },
      { kind: "end", dueAt: at("16:00:00") },
    ];
    const rows = [
      row(1, "11:50:00", { x: 1, y: 1 }),
      row(1, "12:10:00", { x: 520, y: 520 }),
      row(1, "12:05:00", { x: 400, y: 400 }),
      row(1, "12:20:00", { x: 600, y: 600 }),
    ];
    expect(trailOf(rows, readings)).toEqual([
      { i: 1, x: 520, y: 520, at: at("12:10:00") },
      { i: 2, x: 600, y: 600, at: at("12:20:00") },
    ]);
  });
});

describe("kvkMudView", () => {
  let db: Db;
  let eventId = 0;
  const OURS = 900_001;
  const OTHER = 900_002;
  const history = (rows: { t: string; x: unknown; y: unknown; sid: number; union?: number }[]) => ({
    uid: 1,
    history: rows.map((r) => ({
      observed_at: at(r.t).getTime() / 1000,
      x: r.x,
      y: r.y,
      sid: r.sid,
      union_id: r.union ?? OURS,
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
    expect(m?.members.get(1)).toMatchObject({ n: 2, notSeen: 0 });
    expect(m?.members.has(2)).toBe(false);
    expect(m?.readings.map((r) => r.seen)).toEqual([1, 1, ...Array<number>(14).fill(0)]);
  });

  it("leaves out a row from while the member was in another alliance, even in the own alliance's read", async () => {
    await db.insert(playerReads).values({
      unionId: OURS,
      uid: 1,
      readAt: at("21:30:00"),
      rawJson: history([
        { t: "12:05:00", x: 500, y: 500, sid: 325 }, // ours: in the mud
        { t: "12:20:00", x: 500, y: 500, sid: 328, union: OTHER }, // after moving to another alliance
      ]),
    });
    const m = await kvkMudView(db, OURS, eventId, [1]);
    expect(m?.fights).toBe(1);
    expect(m?.members.get(1)).toMatchObject({ n: 1, notSeen: 0 });
    expect(m?.readings.map((r) => r.seen)).toEqual([1, ...Array<number>(15).fill(0)]);
  });

  it("never puts another alliance's rows in a member's trail (issue 1044, D163)", async () => {
    await db.insert(playerReads).values([
      {
        unionId: OURS,
        uid: 1,
        readAt: at("21:30:00"),
        rawJson: history([
          { t: "12:05:00", x: 510, y: 510, sid: 325 },
          { t: "12:20:00", x: 777, y: 777, sid: 328, union: OTHER }, // while in another alliance
        ]),
      },
      {
        unionId: OTHER,
        uid: 1,
        readAt: at("21:30:00"),
        // Another alliance's read of the same uid, even with rows that name ours.
        rawJson: history([{ t: "12:35:00", x: 888, y: 888, sid: 325 }]),
      },
    ]);
    const samples = eventSlots(FROM, TO).map((t) => ({ kind: "sample", dueAt: new Date(t) }));
    const trail = trailOf(await memberHistory(db, OURS, eventId, 1), samples);
    expect(trail).toEqual([{ i: 0, x: 510, y: 510, at: at("12:05:00") }]);
  });

  it("names only the own alliance's members at a reading, never another alliance's (issue 1114)", async () => {
    const inMud = (union = OURS) => history([{ t: "12:05:00", x: 500, y: 500, sid: 325, union }]);
    await db.insert(playerReads).values([
      { unionId: OURS, uid: 1, readAt: at("21:30:00"), rawJson: inMud() },
      // Our Start member 2, in another alliance's read; uid 3's own read, with a row from another alliance.
      { unionId: OTHER, uid: 2, readAt: at("21:30:00"), rawJson: inMud(OTHER) },
      { unionId: OURS, uid: 3, readAt: at("21:30:00"), rawJson: inMud(OTHER) },
    ]);
    const m = await kvkMudView(db, OURS, eventId, [1, 2, 3]);
    const who = m?.readings.flatMap((r) => [
      ...r.who.inMud,
      ...r.who.outside,
      ...r.who.unknownPlace,
    ]);
    expect(who).toEqual([1]);
  });

  it("never gives a place line from another alliance's rows (issue 1005, D163)", async () => {
    const near = (union = OURS) => history([{ t: "12:05:00", x: 515, y: 515, sid: 325, union }]);
    await db.insert(playerReads).values([
      { unionId: OURS, uid: 1, readAt: at("21:30:00"), rawJson: near() },
      // Another alliance's member, and our member's row from while in another alliance.
      { unionId: OTHER, uid: 2, readAt: at("21:30:00"), rawJson: near(OTHER) },
      { unionId: OURS, uid: 3, readAt: at("21:30:00"), rawJson: near(OTHER) },
    ]);
    const m = await kvkMudView(db, OURS, eventId, [1, 2, 3]);
    expect([...(m?.members.keys() ?? [])]).toEqual([1]);
    expect(m?.members.get(1)?.places).toEqual({ north: 1 });
  });

  it("gives the map the reading's places on the server each history row names, home from the read", async () => {
    await db.insert(playerReads).values({
      unionId: OURS,
      uid: 1,
      readAt: at("21:30:00"),
      homeSid: 325,
      rawJson: history([
        { t: "12:05:00", x: 509, y: 509, sid: 328 },
        { t: "12:20:00", x: 500, y: 500, sid: 325 },
      ]),
    });
    const m = await mudPlacesAt(db, OURS, eventId, [1], at("12:00:00"));
    expect(m?.servers).toEqual([
      { sid: 328, home: false, places: [{ x: 509, y: 509, mud: true }] },
    ]);
    expect(await mudPlacesAt(db, OURS, eventId, [1], at("16:00:00"))).toBeNull();
  });
});

describe("fighting outside the mud and fighting with no place (phase 1b)", () => {
  const uids = new Set([1, 2, 3, 4]);
  const noon = at("12:00:00").getTime();
  /** Who gained kills (D173's known gains) in the step from 12:00; no other step is known. */
  const gained = (...who: number[]) => new Map([[noon, new Set(who)]]);
  const at12 = (rows: PlaceRow[], g: Map<number, Set<number>>) =>
    kvkMudOf(rows, uids, FROM, TO, g).readings[0];
  // One tile past the square's edge: the nearest place that is not in the mud.
  const EDGE_OUT = { x: MUD.hi + 1, y: 500 };
  const EDGE_IN = { x: MUD.hi, y: 500 };

  it("counts a known place outside with kills as fighting outside, at the zone's edge", () => {
    const r = at12([row(1, "12:01:00", EDGE_OUT), row(2, "12:02:00", EDGE_IN)], gained(1, 2));
    expect(r).toMatchObject({ inMud: 1, outside: 1, unknownPlace: 0 });
  });

  it("never counts a place outside without kills as fighting", () => {
    const r = at12([row(1, "12:01:00", OUT), row(2, "12:02:00", IN)], gained(2));
    expect(r).toMatchObject({ inMud: 1, outside: 0, unknownPlace: 0 });
  });

  it("counts kills with no place row in that reading as fighting, place unknown", () => {
    // uid 3 has a row, but in the next reading: not this one's.
    const r = at12([row(2, "12:02:00", IN), row(3, "12:15:00", OUT)], gained(3, 4));
    expect(r).toMatchObject({ inMud: 1, outside: 0, unknownPlace: 2 });
  });

  it("says not known, never 0, for a reading whose step has no known kills", () => {
    const m = kvkMudOf([row(1, "12:16:00", OUT)], uids, FROM, TO, gained(1));
    expect(m.readings[1]).toMatchObject({ seen: 1, outside: null, unknownPlace: null });
    expect(kvkMudOf([], uids, FROM, TO).readings[0]).toMatchObject({
      outside: null,
      unknownPlace: null,
    });
  });

  it("names each reading's members by group: in the mud, fighting outside, fighting with no place (issue 1114)", () => {
    const m = kvkMudOf(
      [row(1, "12:01:00", OUT), row(2, "12:02:00", IN), row(3, "12:16:00", IN)],
      uids,
      FROM,
      TO,
      gained(1, 4),
    );
    expect(m.readings[0]?.who).toEqual({ inMud: [2], outside: [1], unknownPlace: [4] });
    // The next step's kills are not known: nobody fights there, the mud still names its member.
    expect(m.readings[1]?.who).toEqual({ inMud: [3], outside: [], unknownPlace: [] });
  });

  it("gives the debrief counts and uids, never a place, in its readings", () => {
    const m = kvkMudOf(
      [row(1, "12:01:00", OUT), row(2, "12:02:00", IN)],
      uids,
      FROM,
      TO,
      gained(1),
    );
    expect(findBlockedKeys(m.readings)).toEqual([]);
    expect(Object.keys(m.readings[0] ?? {}).sort()).toEqual(
      ["at", "fight", "inMud", "outside", "seen", "unknownPlace", "who"].sort(),
    );
  });
});

describe("mudPlacesOf", () => {
  const SLOT = at("12:15:00");
  const place = (uid: number, hhmm: string, p: { x: number; y: number }, sid: number | null) =>
    ({ ...row(uid, hhmm, p), sid, homeSid: 325 }) satisfies ServerPlaceRow;

  it("puts each member's newest row of the reading on its server, home first", () => {
    const m = mudPlacesOf(
      [
        place(1, "12:16:00", OUT, 325),
        place(1, "12:29:00", IN, 328), // newest: on the opponent's server
        place(2, "12:20:00", IN, 325),
        place(3, "12:21:00", OUT, null),
        place(4, "12:30:00", IN, 325), // the next reading's
      ],
      SLOT,
    );
    expect(m?.inMud).toBe(2);
    expect(m?.servers.map((s) => [s.sid, s.home, s.places.length])).toEqual([
      [325, true, 1],
      [328, false, 1],
      [null, false, 1],
    ]);
    expect([m?.first, m?.last]).toEqual([at("12:20:00"), at("12:29:00")]);
  });

  it("shows nothing at a reading where nobody is in the mud", () => {
    expect(mudPlacesOf([place(1, "12:16:00", OUT, 325)], SLOT)).toBeNull();
  });
});
