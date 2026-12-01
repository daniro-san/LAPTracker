// The recruit check's recent events (issue 974): each figure is the D173 rule's (lib/kills.ts) as the public
// pages read it, with its tracker times and the turnout the event pages show; 0 is a known figure and an unknown
// is never 0; "not seen" proves nothing; manual rounds and events without a taken End are left out; while paused
// nothing is read; no private roster field leaves. Invented data, PGlite.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { type KillsReading, type KillsRow } from "../kills";
import { BLUE, MIN, reading, RED, row } from "../kills.test-helpers";
import { findBlockedKeys } from "../queries/blocked-keys";
import { eventKills } from "../queries/kills";
import { storeEvent, watched } from "../queries/kills.test-helpers";
import { eventWindows } from "../schema";
import { RECRUIT_EVENTS, recentEvent, recentEvents } from "./recruit-events";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const ME = 7;
const red = { unionId: RED, tag: `T${RED}` };

/** A row whose members carry a might: `[uid, kills, might]`. */
const mighty = (unionId: number, at: number, members: [number, number | null, number][]) => {
  const base = row(
    unionId,
    at,
    members.map(([uid, kills]) => [uid, kills] as const),
  );
  return {
    ...base,
    members: base.members.map((m, i) => ({ ...m, might: members[i]?.[2] ?? null })),
  } satisfies KillsRow;
};

/** A one-window event on `day`: Start and End as given. */
const store = (day: number, readings: KillsReading[], values = {}) =>
  storeEvent(db, { day, expected: [RED, BLUE], readings, values });

const twoReadings = (start: KillsRow[], end: KillsRow[]) => [
  reading("start", start),
  reading("end", end),
];

describe("the recruit check's recent events (issue 974)", () => {
  it("takes kills gained, might change, tracker times and turnout from the D173 rule", async () => {
    const { eventId } = await store(
      0,
      twoReadings(
        [
          mighty(RED, 0, [
            [ME, 100, 5_000],
            [8, 50, 1],
            [9, 10, 1],
          ]),
        ],
        [
          mighty(RED, 120, [
            [ME, 160, 4_000],
            [8, 50, 1],
            [9, 30, 1],
          ]),
        ],
      ),
    );
    const recent = await recentEvents(db, ME, new Map([[eventId, red]]), false);
    const [e] = recent.events;
    const truth = await eventKills(db, eventId, "start", "end");
    expect(e?.kills).toBe(truth?.members.find((m) => m.uid === ME)?.gain);
    expect(e).toMatchObject({
      seen: true,
      alliance: red,
      kills: 60,
      might: -1_000,
      why: null,
      tracker: { from: 0, to: 120 * MIN },
      turnout: { gainers: 2, counted: 3 },
    });
    expect(recent).toMatchObject({ seen: 1, known: 1, gained: 1, paused: false });
  });

  it("keeps 0 as a known figure, and an unknown gain as null with its reason, never 0", async () => {
    const zero = await store(
      0,
      twoReadings([row(RED, 0, { [ME]: 40 })], [row(RED, 60, { [ME]: 40 })]),
    );
    // Listed at the Start only, with every alliance read at both: not in both lists.
    const left = await store(
      1,
      twoReadings(
        [row(RED, 0, { [ME]: 40 }), row(BLUE, 0, { 9: 1 })],
        [row(RED, 60, { 8: 1 }), row(BLUE, 60, { 9: 1 })],
      ),
    );
    const listed = new Map([
      [zero.eventId, red],
      [left.eventId, red],
    ]);
    const recent = await recentEvents(db, ME, listed, false);
    const by = new Map(recent.events.map((e) => [e.id, e]));
    expect(by.get(zero.eventId)).toMatchObject({ kills: 0, why: null });
    expect(by.get(left.eventId)).toMatchObject({ kills: null, why: "lists", turnout: null });
    expect(recent).toMatchObject({ seen: 2, known: 1, gained: 0 });
  });

  it("says not seen, with no figure, when no reading of the event lists the player", async () => {
    await store(0, twoReadings([row(RED, 0, { 8: 1 })], [row(RED, 60, { 8: 5 })]));
    const recent = await recentEvents(db, ME, new Map(), false);
    expect(recent.events[0]).toMatchObject({
      seen: false,
      alliance: null,
      kills: null,
      why: null,
      might: null,
      tracker: null,
    });
    expect(recent).toMatchObject({ seen: 0, known: 0, gained: 0 });
  });

  it("follows the alliance the rule counts a switcher in, their End's, and names their Start's", async () => {
    const { eventId } = await store(
      0,
      twoReadings(
        [row(RED, 0, { [ME]: 10, 8: 1 }), row(BLUE, 0, { 9: 1 })],
        [row(RED, 60, { 8: 1 }), row(BLUE, 60, { [ME]: 30, 9: 1 })],
      ),
    );
    const recent = await recentEvents(db, ME, new Map([[eventId, red]]), false);
    expect(recent.events[0]).toMatchObject({
      kills: 20,
      alliance: { unionId: BLUE, tag: `T${BLUE}` },
      startAlliance: red,
    });
  });

  it("says why an event has no kills result: several windows, else figures not ready", async () => {
    const { eventId } = await storeEvent(db, {
      day: 0,
      expected: [RED],
      readings: [
        reading("start", [row(RED, 0, { [ME]: 1 })]),
        reading("w1-end", [row(RED, 30, { [ME]: 5 })]),
        reading("w2-start", [row(RED, 60, { [ME]: 5 })], 2),
        reading("end", [row(RED, 90, { [ME]: 9 })], 2),
      ],
    });
    const at = (h: number) => new Date(Date.UTC(2026, 0, 1, h));
    await db.insert(eventWindows).values([
      { eventId, n: 1, beforeAt: at(10), afterAt: at(11) },
      { eventId, n: 2, beforeAt: at(12), afterAt: at(13) },
    ]);
    const recent = await recentEvents(db, ME, new Map([[eventId, red]]), false);
    expect(recent.events[0]).toMatchObject({ seen: true, kills: null, why: "range" });
    // One window and no result (an End being read again): a neutral reason, never "range".
    const event = { id: 1, name: "Event", eventAtUtc: at(12), several: false };
    expect(recentEvent(event, null, red, false)).toMatchObject({ kills: null, why: "not_ready" });
  });

  it("leaves out manual rounds and events whose End was not taken, newest first, at most six", async () => {
    const ids: number[] = [];
    for (let day = 0; day < RECRUIT_EVENTS + 1; day++)
      ids.push(
        (await store(day, twoReadings([row(RED, 0, { [ME]: 1 })], [row(RED, 60, { [ME]: 2 })])))
          .eventId,
      );
    const manual = await store(
      20,
      twoReadings([row(RED, 0, { [ME]: 1 })], [row(RED, 60, { [ME]: 2 })]),
      { manual: true, visibility: "history" },
    );
    const running = await storeEvent(db, {
      day: 21,
      expected: [RED],
      readings: twoReadings([row(RED, 0, { [ME]: 1 })], [row(RED, 60, { [ME]: 2 })]),
      status: { end: "running" },
    });
    const noEnd = await store(22, [reading("start", [row(RED, 0, { [ME]: 1 })])]);
    const recent = await recentEvents(db, ME, new Map(), false);
    const shown = recent.events.map((e) => e.id);
    expect(shown).toEqual(ids.slice(1).reverse());
    for (const id of [manual.eventId, running.eventId, noEnd.eventId])
      expect(shown).not.toContain(id);
  });

  it("reads no kills while the gains are paused, and shows every figure as not known", async () => {
    const { eventId } = await store(
      0,
      twoReadings([row(RED, 0, { [ME]: 1 })], [row(RED, 60, { [ME]: 9 })]),
    );
    const { db: counted, seen } = watched(db);
    const recent = await recentEvents(counted, ME, new Map([[eventId, red]]), true);
    expect(seen.selects).toBe(0);
    expect(recent.events[0]).toMatchObject({
      seen: true,
      alliance: red,
      kills: null,
      why: "paused",
      might: null,
      turnout: null,
    });
    expect(recent).toMatchObject({ known: 0, paused: true });
  });

  it("carries no private roster field of another alliance's player", async () => {
    const { eventId } = await store(
      0,
      twoReadings([row(BLUE, 0, { [ME]: 1, 8: 2 })], [row(BLUE, 60, { [ME]: 9, 8: 2 })]),
    );
    const recent = await recentEvents(db, ME, new Map([[eventId, null]]), false);
    expect(recent.events[0]?.kills).toBe(8);
    expect(findBlockedKeys(recent)).toEqual([]);
    const text = JSON.stringify(recent);
    for (const secret of ["77777", "88888", "photos.test", "raw", "Member 8"])
      expect(text).not.toContain(secret);
  });
});
