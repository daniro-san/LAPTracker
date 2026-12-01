// D173 (issue 929, PR D4), with `D173_FIGURES_ON` forced on and off: "Through the event" on the player page
// takes each kills change from lib/kills.ts's timeline of the player (`playerEventKills`' steps), window by
// window. A gain that skips a reading with no known value says when it starts, and one across a change of
// alliance is marked, and the End line shows its tracker times (PR D6). Off, every line is today's. Invented
// events on PGlite.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { testContext } from "@/lib/app-context.test-helpers";
import { copy } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { textOf } from "@/lib/html.test-helpers";
import type { KillsReading } from "@/lib/kills";
import { throughEvent, type ThroughLine } from "@/lib/queries";
import { playerEventKills } from "@/lib/queries/kills";
import { storeEvent } from "@/lib/queries/kills.test-helpers";

import { at, DAY, READINGS, row, slot } from "./event-gains.test-helpers";
import { makeClock } from "./format";

const holder: { ctx: AppContext | null; on: boolean } = { ctx: null, on: true };
vi.mock("@/lib/kills-switch", () => ({
  get D173_FIGURES_ON() {
    return holder.on;
  },
  KILLS_GAINS_PAUSED: false,
}));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
vi.mock("@/lib/env", async (original) => ({
  ...(await original<typeof import("@/lib/env")>()),
  getEnv: () => holder.ctx?.env,
}));

const { loadPlayerSteps } = await import("./event-gains");
const { sharedPlayerEvent } = await import("./public-reads");
const { PlayerThroughEvent } = await import("./PlayerThroughEvent");

vi.setConfig({ testTimeout: 60_000 });

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  holder.ctx = testContext(db).ctx;
  holder.on = true;
});

const store = (readings: readonly KillsReading[]) =>
  storeEvent(db, { day: DAY, expected: [1, 2, 3], readings });

const clock = makeClock("en", "UTC");
/** The End line's time: the fixture stores every run as finished at 12:00, so `endReadAt` takes it as an early
 * End. */
const END = "12:00";

/** The lines as the player page builds them (`throughOf`). */
async function linesOf(uid: number, eventId: number) {
  const readings = (await sharedPlayerEvent(uid, eventId)) ?? [];
  return throughEvent(readings, await loadPlayerSteps(uid, eventId));
}

/** Each reading line's time, kills change, and the time a D173 gain starts at when it is not the line's. */
const kills = (lines: ThroughLine[]) =>
  lines.flatMap((l) =>
    l.kind === "reading"
      ? [
          [
            clock.hhmm(l.reading.at),
            l.reading.dKills,
            l.reading.killsSince ? clock.hhmm(l.reading.killsSince) : null,
            l.reading.switched === true,
          ],
        ]
      : [],
  );

const drawn = (lines: ThroughLine[]) =>
  textOf(
    renderToStaticMarkup(
      createElement(PlayerThroughEvent, {
        uid: 21,
        options: [{ id: 1, label: "Event" }],
        selected: 1,
        lines,
        windows: 1,
        keep: {},
        live: null,
        clock,
        locale: "en",
        copy,
      }),
    ),
  );

describe("Through the event on D173's kills gained", () => {
  it("take each kills change from the player's timeline, marking a change of alliance", async () => {
    const { eventId } = await store(READINGS);
    // 21 moves from alliance 2 to alliance 1 between 12:15 and 12:30; 14's End value is unknown.
    const lines = await linesOf(21, eventId);
    expect(kills(lines)).toEqual([
      ["12:00", null, null, false],
      ["12:15", 5, null, false],
      ["12:30", 3, null, true],
      [END, 2, null, false],
    ]);
    const truth = await playerEventKills(db, eventId, 21, { from: "start", to: "end" });
    expect(truth?.steps.map((s) => [s.to, s.gain, s.switched])).toEqual([
      [slot(15), 5, false],
      [slot(30), 3, true],
      ["end", 2, false],
    ]);
    expect(drawn(lines)).toMatch(/▲ \+ 3 3 · changed alliance/);
    expect(kills(await linesOf(14, eventId)).map(([time, d]) => [time, d])).toEqual([
      ["12:00", null],
      ["12:15", 20],
      ["12:30", 20],
      [END, null],
    ]);
  });

  it("say when a gain starts that skips a reading with no known value", async () => {
    // 11's kills are unknown at 12:15: the known gain runs from the Start to 12:30.
    const gap: KillsReading[] = [
      { key: "start", window: 1, rows: [row(1, 0, [[11, 1000]])] },
      { key: slot(15), window: 1, rows: [row(1, 14, [[11, null]])] },
      { key: slot(30), window: 1, rows: [row(1, 29, [[11, 1080]])] },
      { key: "end", window: 1, rows: [row(1, 119, [[11, 1100]])] },
    ];
    const { eventId } = await store(gap);
    const lines = await linesOf(11, eventId);
    expect(kills(lines)).toEqual([
      ["12:00", null, null, false],
      ["12:15", null, null, false],
      ["12:30", 80, "12:00", false],
      [END, 20, null, false],
    ]);
    expect(drawn(lines)).toMatch(/▲ \+ 80 80 · since 12:00/);
  });

  it("count each window by itself, never the time between two windows", async () => {
    const w2 = (minutes: number) => new Date(at(minutes)).toISOString().slice(0, 16) + "Z";
    const two: KillsReading[] = [
      { key: "start", window: 1, rows: [row(1, 0, [[11, 1000]])] },
      { key: slot(15), window: 1, rows: [row(1, 14, [[11, 1040]])] },
      { key: "w1-end", window: 1, rows: [row(1, 29, [[11, 1050]])] },
      { key: "w2-start", window: 2, rows: [row(1, 600, [[11, 9000]])] },
      { key: w2(615), window: 2, rows: [row(1, 614, [[11, 9030]])] },
      { key: "end", window: 2, rows: [row(1, 660, [[11, 9050]])] },
    ];
    const { eventId } = await store(two);
    // Window 2's first change is from its own Start (9,000), never from window 1's 1,040.
    expect(kills(await linesOf(11, eventId)).map(([time, d]) => [time, d])).toEqual([
      ["12:00", null],
      ["12:15", 40],
      ["22:15", 30],
      [END, 20],
    ]);
  });

  it("show the End line's tracker times, never when the End was read (PR D6)", async () => {
    // The End rows' data is from 13:59; the fixture's run finished at 12:00, which today's line shows.
    const { eventId } = await store(READINGS);
    const lines = await linesOf(21, eventId);
    const end = lines.at(-1);
    expect(end?.kind === "reading" && end.reading.tracker).toEqual([at(119), at(119)]);
    expect(drawn(lines)).toContain("13:59 End · tracker data");
    expect(drawn(lines)).not.toContain(`${END} End`);
  });

  it("keep today's lines while the switch is off", async () => {
    holder.on = false;
    const { eventId } = await store(READINGS);
    expect(await loadPlayerSteps(21, eventId)).toBeUndefined();
    const readings = (await sharedPlayerEvent(21, eventId)) ?? [];
    const lines = await linesOf(21, eventId);
    expect(lines).toEqual(throughEvent(readings));
    expect(kills(lines)).toEqual([
      ["12:00", null, null, false],
      ["12:15", 5, null, false],
      ["12:30", 3, null, false],
      [END, 2, null, false],
    ]);
    expect(drawn(lines)).not.toContain("changed alliance");
    expect(drawn(lines)).toContain(`${END} End`);
    expect(drawn(lines)).not.toContain("tracker data");
  });
});
