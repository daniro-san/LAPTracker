// D173 (issue 929, PR D3), with `D173_FIGURES_ON` forced on and off: War turnout and kill share vs might share
// on the event page, the End's picture and message and the merge simulator take lib/kills.ts's figures for the
// same readings, so the two sections agree; the End's kills lines carry their places and tracker times. Off,
// every figure is today's. Invented events on PGlite.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { TEST_ENV, testContext } from "@/lib/app-context.test-helpers";
import { copy } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { eventImage } from "@/lib/event-image";
import type { KillsReading } from "@/lib/kills";
import { allianceMoversSoFar, mergePage } from "@/lib/queries";
import { earlierRatios } from "@/lib/queries/carried";
import { eventKills } from "@/lib/queries/kills";
import { storeEvent } from "@/lib/queries/kills.test-helpers";
import { allianceSnapshots } from "@/lib/schema";

import { DAY, finishEnd, READINGS, row } from "./event-gains.test-helpers";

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
// War turnout and kill share are read only while their flags are on (D91).
vi.mock("@/lib/flags", async (original) => ({
  ...(await original<typeof import("@/lib/flags")>()),
  isOn: async (flag: string) => flag === "war-turnout" || flag === "kill-vs-might",
}));
vi.mock("@/lib/event-image", () => ({ eventImage: vi.fn(async () => new Uint8Array([137])) }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ "accept-language": "en" }),
}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => undefined,
}));

const { loadEventPage } = await import("./event-page");
const { allianceScope } = await import("./mover-lists");

vi.setConfig({ testTimeout: 60_000 });

const TURNOUT_ON = { ...TEST_ENV, LOCAL_FLAGS: "war-turnout" };

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  holder.ctx = testContext(db).ctx;
  holder.on = true;
  vi.mocked(eventImage).mockClear();
});

const store = (readings: readonly KillsReading[], expected = [1, 2, 3]) =>
  storeEvent(db, { day: DAY, expected, readings });

/** The merge simulator's page for alliances 1 and 2, whose newest rosters are the event's (`memberCount` is
 * what makes a stored roster usable there). */
async function mergeOf() {
  await db.update(allianceSnapshots).set({ memberCount: 1 });
  return mergePage(db, [1, 2], [1, 2, 3], undefined, true);
}

/** The public message's text as Discord got it. */
const publicPost = (posts: readonly { url: string; content: string }[]) =>
  posts.find((p) => p.url.includes("public"))?.content;

type Lists = { withKills: { unionId: number; n: number; gainers: number; gained: number }[] };
/** Each alliance's turnout figures, by id. */
const turnoutOf = (lists: Lists | null | undefined) =>
  new Map(lists?.withKills.map((t) => [t.unionId, [t.n, t.gainers, t.gained]]));

describe("War turnout and kill share vs might share on D173's kills gained", () => {
  it("count only members with a known gain, and give both sections the same figures", async () => {
    const { eventId } = await store(READINGS);
    const truth = await eventKills(db, eventId, "start", "end");
    // From the result: members with a known gain, those above 0, and the gain.
    const expected = new Map(
      truth?.alliances.map((a) => [a.unionId, [a.counted, a.gainers, a.gain]]),
    );
    // Alliance 1: only 11 (+100) counts. 14's unknown value, the joiner 13, the leaver 12 and the switcher 21
    // neither count nor lower its share.
    expect(expected).toEqual(
      new Map([
        [1, [1, 1, 100]],
        [2, [1, 1, 60]],
        [3, [1, 1, 30]],
      ]),
    );
    const { page } = await loadEventPage(eventId);
    expect(turnoutOf(page?.turnout)).toEqual(expected);
    // Kill share: each alliance's gain over the server's (190), biggest gap over might share (3/6, 2/6, 1/6)
    // first; its "with kills" is the turnout's.
    const rows = page?.carried?.rows.map((r) => [r.unionId, r.killShare, r.turnout]);
    expect(rows).toEqual([
      [1, 100 / 190, { gainers: 1, n: 1 }],
      [3, 30 / 190, { gainers: 1, n: 1 }],
      [2, 60 / 190, { gainers: 1, n: 1 }],
    ]);
    expect(page?.carried?.totals.killsGained).toBe(truth?.server.gain);
  });

  it("take the earlier events' ratios from the same rule", async () => {
    // Alliance 1's 15 has no kills at the Start: today's rule counts their 5,000 at the End as a gain.
    const unknownStart: KillsReading[] = [
      {
        key: "start",
        window: 1,
        rows: [
          row(1, 0, [
            [11, 1000],
            [15, null],
          ]),
          row(2, 0, [[22, 700]]),
        ],
      },
      {
        key: "end",
        window: 1,
        rows: [
          row(1, 119, [
            [11, 1100],
            [15, 5000],
          ]),
          row(2, 119, [[22, 800]]),
        ],
      },
    ];
    await store(unknownStart, [1, 2]);
    const later = new Date(Date.UTC(2026, 6, 1));
    // Might at Start: 2 and 1 (one per member). On D173 both gained 100: kill share 1/2 over might share 2/3.
    expect((await earlierRatios(db, later)).get(1)?.[0]).toBeCloseTo(0.5 / (2 / 3));
    holder.on = false;
    expect((await earlierRatios(db, later)).get(1)?.[0]).toBeCloseTo(5100 / 5200 / (2 / 3));
  });

  it("give the End's picture and message, and the merge simulator, the same turnout", async () => {
    const { eventId } = await store(READINGS);
    const { page } = await loadEventPage(eventId);
    const { drawn, posts } = await finishEnd(db, eventId, { env: TURNOUT_ON });
    expect(drawn?.turnout).toEqual(page?.turnout);
    expect(publicPost(posts)).toContain("Most members with kills gained: [T1] 100 %");
    const merge = await mergeOf();
    expect([merge.merge?.a.turnout?.n, merge.merge?.a.turnout?.gainers]).toEqual([1, 1]);
  });

  it("show no turnout or kill share across two windows, nor while times don't allow comparing", async () => {
    const two: KillsReading[] = [
      READINGS[0] as KillsReading,
      { key: "w1-end", window: 1, rows: [row(1, 44, [[11, 1010]]), row(2, 44, [[22, 701]])] },
      { key: "w2-start", window: 2, rows: [row(1, 600, [[11, 9000]]), row(2, 600, [[22, 900]])] },
      { key: "end", window: 2, rows: [row(1, 660, [[11, 9050]]), row(2, 660, [[22, 905]])] },
    ];
    const { eventId } = await store(two, [1, 2]);
    const { page } = await loadEventPage(eventId);
    expect([page?.turnout, page?.carried]).toEqual([null, null]);

    await truncateAll(db);
    holder.ctx = testContext(db).ctx;
    // Alliance 2's End data is 10 minutes after alliance 1's: no total across them (`times_apart`).
    const apart: KillsReading[] = [
      { key: "start", window: 1, rows: [row(1, 0, [[11, 1000]]), row(2, 0, [[22, 700]])] },
      { key: "end", window: 1, rows: [row(1, 110, [[11, 1100]]), row(2, 120, [[22, 760]])] },
    ];
    const late = await store(apart, [1, 2]);
    expect((await eventKills(db, late.eventId, "start", "end"))?.why).toContain("times_apart");
    const shown = (await loadEventPage(late.eventId)).page;
    expect([shown?.turnout, shown?.carried]).toEqual([null, null]);
  });

  it("keep today's turnout and kill share while the switch is off", async () => {
    holder.on = false;
    const { eventId } = await store(READINGS);
    const { page } = await loadEventPage(eventId);
    // Today's rule: everyone in both rosters, a null as 0, so 14 counts in alliance 1 and gains nothing.
    expect(turnoutOf(page?.turnout)).toEqual(
      new Map([
        [1, [2, 1, 100]],
        [2, [1, 1, 60]],
        [3, [1, 1, 30]],
      ]),
    );
    expect(page?.carried?.rows.find((r) => r.unionId === 1)?.turnout).toEqual({
      gainers: 1,
      n: 2,
    });
    expect(page?.carried?.totals.killsGained).toBe(190);
    const { drawn, posts } = await finishEnd(db, eventId, { env: TURNOUT_ON });
    expect(turnoutOf(drawn?.turnout).get(1)).toEqual([2, 1, 100]);
    expect(publicPost(posts)).toContain("Most members with kills gained: [T2] 100 %");
    expect((await mergeOf()).merge?.a.turnout?.n).toBe(2);
  });
});

describe("The End's kills lines on D173's kills gained", () => {
  it("put each place and the End's tracker times on the Discord lines", async () => {
    const { eventId } = await store(READINGS);
    vi.mocked(eventImage).mockResolvedValueOnce(null as never);
    const { posts } = await finishEnd(db, eventId);
    // The End's rows are from 13:59 UTC, 11:59 on the test server's clock; the picture says the same.
    const { killsHeading } =
      await vi.importActual<typeof import("@/lib/event-image")>("@/lib/event-image");
    const drawn = vi.mocked(eventImage).mock.calls.at(-1)?.[0];
    expect(drawn && killsHeading(drawn)).toBe("Kills ▲ · tracker data 11:59");
    expect(publicPost(posts)).toContain(
      "**Kills ▲**\nEnd · tracker data 11:59 server time\n#1 [T1] Alliance 1 ▲ +100\n#2 [T2] Alliance 2 ▲ +60\n#3 [T3] Alliance 3 ▲ +30",
    );
  });

  it("show each kills place on Biggest changes, also for an alliance with no row of its own", async () => {
    const { eventId } = await store(READINGS);
    const { page } = await loadEventPage(eventId);
    const scope = allianceScope(page?.movers.alliances ?? null, eventId, new Map(), copy);
    expect(scope.lists.killsGains?.map((m) => [m.key, m.rank])).toEqual([
      ["1", { n: "1" }],
      ["2", { n: "2" }],
      ["3", { n: "3" }],
    ]);
    // The standings have no row for alliance 3: it keeps its place, under the result's label.
    const gains = await eventKills(db, eventId, "start", "end");
    const labels = new Map(
      [1, 2].map((id) => [id, { tag: null, name: null, badgeId: null, rank: id }]),
    );
    const top = allianceMoversSoFar([], labels, gains).killsGains;
    expect(top).toMatchObject([
      { row: { unionId: 1, tag: "T1" }, rank: 1 },
      { row: { unionId: 2, tag: "T2" }, rank: 2 },
      { row: { unionId: 3, tag: "T3" }, rank: 3 },
    ]);
  });

  it("send no kills lines when the End has no usable row, never a sample's figures as the End's", async () => {
    const failed = (r: ReturnType<typeof row>) => Object.assign(r, { isFresh: false });
    const ended: KillsReading[] = [
      ...READINGS.slice(0, 3),
      { key: "end", window: 1, rows: [failed(row(1, 119, [[11, 1100]])), failed(row(2, 119, []))] },
    ];
    const { eventId } = await store(ended);
    // `end` is then the newest sample: a figure, but not the End's.
    expect((await eventKills(db, eventId, "start", "end"))?.to).not.toBe("end");
    const { drawn } = await finishEnd(db, eventId);
    expect(drawn?.gains).toBeNull();
  });

  it("send no kills lines from window 1's After, which is not the End", async () => {
    // The event's window rows could not be read, so window 1's After posts as if it were the last.
    const w1: KillsReading[] = [
      READINGS[0] as KillsReading,
      { key: "w1-end", window: 1, rows: [row(1, 44, [[11, 1010]]), row(2, 44, [[22, 701]])] },
    ];
    const { eventId } = await store(w1, [1, 2]);
    vi.mocked(eventImage).mockResolvedValueOnce(null as never);
    const { posts } = await finishEnd(db, eventId, { window: 1 });
    expect(publicPost(posts)).not.toContain("Kills ▲");
    expect(vi.mocked(eventImage).mock.calls.every(([input]) => !input.gains)).toBe(true);
  });
});
