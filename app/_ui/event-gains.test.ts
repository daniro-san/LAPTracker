// D173 on the event pages (issue 929, PR D and D2), with `D173_FIGURES_ON` forced on: the ledger and its link
// cards and preview, the live strip and standings, the alliance page, Biggest changes, and the End's picture and
// Discord message all show lib/kills.ts's gain for the same readings. Invented events on PGlite, read through
// the pages' own loaders, the D143 cache and the End's notifier.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { testContext } from "@/lib/app-context.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { eventImage } from "@/lib/event-image";
import { topOf, type KillsReading } from "@/lib/kills";
import { discordClock, publicSnapshotMessage, topGains } from "@/lib/notify";
import { allianceMoversSoFar } from "@/lib/queries";
import { eventKills } from "@/lib/queries/kills";
import { storeEvent } from "@/lib/queries/kills.test-helpers";
import { notifyFinished } from "@/lib/run-notify";

const holder: { ctx: AppContext | null; on: boolean } = { ctx: null, on: true };
vi.mock("@/lib/kills-switch", () => ({
  get D173_FIGURES_ON() {
    return holder.on;
  },
}));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
vi.mock("@/lib/env", async (original) => ({
  ...(await original<typeof import("@/lib/env")>()),
  getEnv: () => holder.ctx?.env,
}));
vi.mock("@/lib/flags", async (original) => ({
  ...(await original<typeof import("@/lib/flags")>()),
  isOn: async () => false,
}));
// The End's picture is seen at its input, as in lib/run-notify-turnout.test.ts.
vi.mock("@/lib/event-image", () => ({ eventImage: vi.fn(async () => new Uint8Array([137])) }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ "accept-language": "en" }),
}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => undefined,
}));

const { eventCardRows, loadEventPage, loadProgress } = await import("./event-page");
const { loadAlliance } = await import("./alliance-page");
const { eventRouteMetadata } = await import("./event-route");
const { cardText, eventCard } = await import("./link-card-facts");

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

const DAY = 1;
const T0 = Date.UTC(2026, 0, 1 + DAY, 12);
const at = (minutes: number) => T0 + minutes * 60_000;
type Members = [uid: number, kills: number | null][];
const row = (unionId: number, minutes: number, members: Members) => ({
  unionId,
  tag: `T${unionId}`,
  name: `Alliance ${unionId}`,
  at: at(minutes),
  totalKills: members.reduce((s, [, k]) => s + (k ?? 0), 0),
  members: members.map(([uid, kills]) => ({ uid, name: `P${uid}`, kills })),
});
const slot = (minutes: number) => new Date(at(minutes)).toISOString().slice(0, 16) + "Z";

/**
 * Alliance 1: 11 stays (+100 at the End), 12 leaves, 13 joins with 5M lifetime kills, 14's kills are unknown at
 * the End, and 21 switches in from alliance 2. Alliance 2: 22 stays (+60). Alliance 3: 31 stays (+30), and the
 * newest sample missed it.
 */
const READINGS: KillsReading[] = [
  {
    key: "start",
    window: 1,
    rows: [
      row(1, 0, [
        [11, 1000],
        [12, 2000],
        [14, 500],
      ]),
      row(2, 0, [
        [21, 3000],
        [22, 700],
      ]),
      row(3, 0, [[31, 10]]),
    ],
  },
  {
    key: slot(15),
    window: 1,
    rows: [
      row(1, 14, [
        [11, 1040],
        [12, 2000],
        [14, 520],
      ]),
      row(2, 14, [
        [21, 3005],
        [22, 710],
      ]),
      row(3, 14, [[31, 15]]),
    ],
  },
  {
    key: slot(30),
    window: 1,
    rows: [
      row(1, 29, [
        [11, 1080],
        [14, 540],
        [21, 3008],
      ]),
      row(2, 29, [[22, 720]]),
    ],
  },
  {
    key: "end",
    window: 1,
    rows: [
      row(1, 119, [
        [11, 1100],
        [13, 5_000_000],
        [14, null],
        [21, 3010],
      ]),
      row(2, 119, [[22, 760]]),
      row(3, 119, [[31, 40]]),
    ],
  },
];

const store = (readings: readonly KillsReading[]) =>
  storeEvent(db, { day: DAY, expected: [1, 2, 3], readings });

const byAlliance = (
  rows: { unionId: number; metrics: { label: string; delta: number | null }[] }[],
) => new Map(rows.map((r) => [r.unionId, r.metrics.find((m) => m.label === "Kills")?.delta]));

describe("the event pages on D173's kills gained", () => {
  it("count only members in the alliance at both readings, at the End, on the ledger, cards and alliance page", async () => {
    const { eventId } = await store(READINGS);
    const truth = await eventKills(db, eventId, "start", "end");
    const expected = new Map(truth?.alliances.map((a) => [a.unionId, a.gain]));
    // The joiner's 5M, the switcher and the unknown value add nothing; the leaver takes nothing away.
    expect(expected).toEqual(
      new Map([
        [1, 100],
        [2, 60],
        [3, 30],
      ]),
    );
    const cards = await eventCardRows(eventId);
    expect(byAlliance(cards?.rows ?? [])).toEqual(expected);
    for (const unionId of [1, 2, 3]) {
      const page = await loadAlliance(eventId, unionId);
      expect(page?.gains?.alliances.find((a) => a.unionId === unionId)?.gain).toBe(
        expected.get(unionId),
      );
    }
  });

  it("show the newest reading while the event runs, with no gain for the alliance it missed", async () => {
    const { eventId } = await store(READINGS.slice(0, 3));
    const truth = await eventKills(db, eventId, "start", "end");
    expect(truth?.to).toBe(slot(30));
    const progress = await loadProgress({ id: eventId, snapshots: [] }, new Date(at(40)));
    const shown = new Map(progress?.standings.map((s) => [s.unionId, s.change?.kills ?? null]));
    expect(shown).toEqual(new Map(truth?.alliances.map((a) => [a.unionId, a.gain])));
    expect(shown).toEqual(
      new Map([
        [1, 120],
        [2, 20],
        [3, null],
      ]),
    );
    expect(progress?.standings.map((s) => s.unionId)).toEqual([1, 2, 3]);
    expect(progress?.killsTotal).toBe(truth?.server.gain);
  });

  it("show no kills change across two windows, never the sum with the time between them", async () => {
    const two: KillsReading[] = [
      { ...(READINGS[0] as KillsReading), window: 1 },
      { key: "w1-end", window: 1, rows: [row(1, 44, [[11, 1010]]), row(2, 44, [[22, 701]])] },
      { key: "w2-start", window: 2, rows: [row(1, 600, [[11, 9000]]), row(2, 600, [[22, 900]])] },
      { key: "end", window: 2, rows: [row(1, 660, [[11, 9050]]), row(2, 660, [[22, 905]])] },
    ];
    const { eventId } = await store(two);
    expect(await eventKills(db, eventId, "start", "end")).toBeNull();
    const cards = await eventCardRows(eventId);
    expect([...byAlliance(cards?.rows ?? []).values()].every((d) => d === null)).toBe(true);
  });

  it("keep today's figures while the switch is off: the stored totals' change", async () => {
    holder.on = false;
    const { eventId } = await store(READINGS);
    const cards = await eventCardRows(eventId);
    expect(byAlliance(cards?.rows ?? []).get(1)).toBe(5_000_000 + 1100 + 3010 - 3500);
    expect((await loadAlliance(eventId, 1))?.gains).toBeUndefined();
  });
});

/** Biggest changes' alliance Kills list as `allianceScope` reads it: id, change and percent base. */
const killsList = (
  list: readonly { row: { unionId: number }; delta: number; base: number | null }[],
) => list.map((m) => [m.row.unionId, m.delta, m.base]);

/** The End's run finishing: the public message as Discord got it, and the picture's input. */
async function finishEnd(eventId: number) {
  const { ctx, posts } = testContext(db);
  const at = new Date(T0);
  await notifyFinished(
    ctx,
    db,
    {
      event: {
        id: eventId,
        name: `Event ${DAY}`,
        isTest: false,
        manual: false,
        postPublic: false,
        discordPublicMessageId: null,
        discordAdminMessageId: null,
        eventAtUtc: at,
        beforeAt: at,
        afterAt: new Date(at.getTime() + 2 * 3_600_000),
      },
      phase: "after",
      origin: "https://lap.test",
    },
    {
      summary: {
        snapshotId: 0,
        phase: "after",
        status: "complete",
        callsUsed: 3,
        quotaRemainingAfter: 700,
        durationMs: 1000,
        error: null,
        stale: [],
        failed: [],
      },
      startedAt: at,
      logWriteFailures: 0,
    },
  );
  return { posts, drawn: vi.mocked(eventImage).mock.calls.at(-1)?.[0] };
}

/** Alliance 3's second member has no kills at the End and no later value, so no limit: places become ranges. */
const OPEN: KillsReading[] = [
  {
    key: "start",
    window: 1,
    rows: [
      row(1, 0, [[11, 1000]]),
      row(2, 0, [[22, 700]]),
      row(3, 0, [
        [31, 10],
        [32, 5],
      ]),
    ],
  },
  {
    key: "end",
    window: 1,
    rows: [
      row(1, 119, [[11, 1100]]),
      row(2, 119, [[22, 760]]),
      row(3, 119, [
        [31, 40],
        [32, null],
      ]),
    ],
  },
];

describe("Biggest changes, the link preview and the End's picture and message on D173's kills gained", () => {
  beforeEach(() => vi.mocked(eventImage).mockClear());

  it("rank the alliances by known kills gained at the End, with no percent, on Biggest changes", async () => {
    const { eventId } = await store(READINGS);
    const truth = await eventKills(db, eventId, "start", "end");
    const top = topOf(truth?.alliances ?? [], 3).map((a) => [a.unionId, a.gain, null]);
    expect(top).toEqual([
      [1, 100, null],
      [2, 60, null],
      [3, 30, null],
    ]);
    const { page } = await loadEventPage(eventId);
    expect(killsList(page?.movers.alliances?.killsGains ?? [])).toEqual(top);
  });

  it("give the End's picture and message the same list, with places", async () => {
    const { eventId } = await store(READINGS);
    const truth = await eventKills(db, eventId, "start", "end");
    const { drawn } = await finishEnd(eventId);
    expect(drawn?.gains).toEqual(truth);
    const [alliances, before] = [drawn?.alliances ?? [], drawn?.before ?? []];
    const pictured = topGains(alliances, before, "kills", drawn?.gains);
    expect(pictured.map((g) => [g.row.a.unionId, g.delta, g.base, g.place])).toEqual([
      [1, 100, null, "1"],
      [2, 60, null, "2"],
      [3, 30, null, "3"],
    ]);
    // Without a picture the text has the same list.
    const summary = { snapshotId: 0, phase: "after", status: "complete" } as const;
    const { description } = publicSnapshotMessage(
      {
        ...summary,
        callsUsed: 3,
        quotaRemainingAfter: 7,
        durationMs: 1,
        error: null,
        stale: [],
        failed: [],
      },
      {
        clock: discordClock("UTC"),
        eventUrl: "",
        finishedAt: new Date(T0),
        nextAt: null,
        alliances,
        before,
        gains: truth,
      },
    );
    expect(description).toContain(
      "[T1] Alliance 1 ▲ +100\n[T2] Alliance 2 ▲ +60\n[T3] Alliance 3 ▲ +30",
    );
  });

  it("show a range of places when an unknown gain could change them", async () => {
    const { eventId } = await store(OPEN);
    const { drawn } = await finishEnd(eventId);
    const pictured = topGains(drawn?.alliances ?? [], drawn?.before ?? [], "kills", drawn?.gains);
    expect(pictured.map((g) => [g.row.a.unionId, g.delta, g.place])).toEqual([
      [1, 100, "1–2"],
      [3, 30, "1–3"],
      [2, 60, "2–3"],
    ]);
  });

  it("name no leader while an alliance missed the newest reading, and none across two windows", async () => {
    const live = await store(READINGS.slice(0, 3));
    const progress = await loadProgress({ id: live.eventId, snapshots: [] }, new Date(at(40)));
    const gains = await eventKills(db, live.eventId, "start", "end");
    expect(gains?.comparable).toBe(false);
    const labels = new Map(
      [1, 2, 3].map((id) => [id, { tag: null, name: null, badgeId: null, rank: id }]),
    );
    expect(allianceMoversSoFar(progress?.standings ?? [], labels, gains).killsGains).toEqual([]);
    // Today's rule ranks them anyway.
    expect(allianceMoversSoFar(progress?.standings ?? [], labels).killsGains).not.toEqual([]);

    await truncateAll(db);
    holder.ctx = testContext(db).ctx;
    const two: KillsReading[] = [
      READINGS[0] as KillsReading,
      { key: "w1-end", window: 1, rows: [row(1, 44, [[11, 1010]]), row(2, 44, [[22, 701]])] },
      { key: "w2-start", window: 2, rows: [row(1, 600, [[11, 9000]]), row(2, 600, [[22, 900]])] },
      { key: "end", window: 2, rows: [row(1, 660, [[11, 9050]]), row(2, 660, [[22, 905]])] },
    ];
    const { eventId } = await store(two);
    const { page } = await loadEventPage(eventId);
    expect(page?.movers.alliances?.killsGains).toEqual([]);
  });

  it("give the link preview the ledger's rows with the same gains as the cards", async () => {
    const { eventId } = await store(READINGS);
    const meta = await eventRouteMetadata(eventId, Promise.resolve({}));
    const cards = await eventCardRows(eventId);
    const title = String(meta.title);
    expect(meta.openGraph?.description).toBe(
      cardText(eventCard(title, null, cards?.rows ?? [], "en")),
    );
  });

  it("keep today's Biggest changes, picture and message while the switch is off", async () => {
    holder.on = false;
    const { eventId } = await store(READINGS);
    const { page } = await loadEventPage(eventId);
    const killsGains = page?.movers.alliances?.killsGains ?? [];
    // The stored totals' change, with its percent of the Start's total.
    expect(killsList(killsGains)[0]).toEqual([1, 5_000_000 + 1100 + 3010 - 3500, 3500]);
    const { drawn } = await finishEnd(eventId);
    expect(drawn && "gains" in drawn ? drawn.gains : undefined).toBeUndefined();
  });
});
