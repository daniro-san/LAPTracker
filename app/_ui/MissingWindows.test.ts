// A reading that can't be taken any more is reported everywhere, at the right moment, also from a cache filled
// before it (issue 951, D160 amendment 2026-11-29b). The real tick, collector, readers, pages and routes on
// PGlite, with the in-memory public cache, which keeps its values until a run ends.
import { eq } from "drizzle-orm";
import { createElement } from "react";
import type { prerender } from "react-dom/static";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { utc } from "@/lib/chaos.test-helpers";
import { IDS, minutes } from "@/lib/collector.test-helpers";
import { RUN_STALE_AFTER_MS } from "@/lib/compute";
import { en } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { allianceSnapshots, events, eventWindows, memberSnapshots, snapshots } from "@/lib/schema";
import { fill } from "@/lib/words";

import {
  down,
  gapsAt,
  gapsIn,
  getEvent,
  getList,
  holder,
  htmlOf,
  later,
  leaveRunning,
  LIMIT,
  NEXT_DAY,
  ownRow,
  pageHtml,
  ran,
  READINGS,
  resetEvents,
  useTestDb,
  type Gaps,
} from "./missing-windows.test-helpers";

vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
vi.mock("@/lib/env", async (original) => ({
  ...(await original<typeof import("@/lib/env")>()),
  getEnv: () => holder.ctx?.env,
}));
vi.mock("@/lib/event-image", () => ({ eventImage: async () => new Uint8Array([1]) }));
vi.mock("@/lib/flags", async (original) => ({
  ...(await original<typeof import("@/lib/flags")>()),
  isOn: async () => false,
}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => undefined,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ "accept-language": "en-GB" }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("./LiveRefresh", () => ({
  LiveRefresh: (p: { at: string }) => createElement("i", null, `refresh ${p.at}`),
}));

const { sharedEvents } = await import("./public-reads");
const { MissingWindows } = await import("./MissingWindows");
const { default: AlliancePage } =
  await import("@/app/(pages)/events/[id]/alliances/[unionId]/page");
const { default: HistoryPage } = await import("@/app/(pages)/alliances/[unionId]/history/page");
const { default: PlayerPage } = await import("@/app/(pages)/players/[uid]/page");
const { default: FightClockPage } = await import("@/app/(pages)/events/fight-clock/page");

vi.setConfig({ testTimeout: 60_000 });

let db: Db;
beforeAll(async () => {
  db = await useTestDb();
});
beforeEach(resetEvents);

describe("a reading that did not run", () => {
  it.each<[string, string[], string, "before" | "after", number]>([
    ["window 1's Start", [], "02:00", "before", 1],
    ["window 1's End", ["02:00"], "02:45", "after", 1],
    ["window 2's Start", ["02:00", "02:45"], "14:15", "before", 2],
    ["window 2's End", ["02:00", "02:45", "14:15"], "15:15", "after", 2],
  ])(
    "%s is missing 1 ms after its limit, as the claim, and not at it",
    async (...[, t, due, p, n]) => {
      const c = await ran(t);
      expect(await gapsAt(c, later(due, minutes(44)))).toEqual({});
      expect(await gapsAt(c, later(due, LIMIT))).toEqual({});
      expect(await gapsAt(c, later(due, LIMIT + 1))).toEqual({ missingWindows: [n] });
      expect(await c.press(p, { window: n })).toMatchObject({ code: "run_too_late" });
    },
  );

  it.each<[string, string[], number[] | undefined]>([
    ["both of window 2", ["02:00", "02:45"], [2]],
    ["window 2's Start only", ["02:00", "02:45", "15:15"], [2]],
    ["window 2's End only", ["02:00", "02:45", "14:15"], [2]],
    ["both of window 1", ["14:15", "15:15"], [1]],
    ["both windows", [], [1, 2]],
    ["nothing", READINGS, undefined],
  ])("the next day, with %s lost", async (_, times, missing) => {
    const c = await ran(times);
    expect(await gapsAt(c, NEXT_DAY)).toEqual(missing ? { missingWindows: missing } : {});
  });

  it("says nothing before its limit when a later window's Start read nothing", async () => {
    const c = await ran(["02:00", "02:45", "14:15"], ["14:15"]);
    expect(await gapsAt(c, utc("14:16"))).toEqual({});
    expect(await gapsAt(c, later("14:15", LIMIT))).toEqual({});
    expect(await gapsAt(c, later("14:15", LIMIT + 1))).toEqual({ missingWindows: [2] });
  });

  it("is also missing when its run read nothing", async () => {
    const c = await ran(READINGS, ["15:15"]);
    expect(await gapsAt(c, later("15:15", LIMIT))).toEqual({});
    expect(await gapsAt(c, later("15:15", LIMIT + 1))).toEqual({ missingWindows: [2] });
  });

  it.each<[string, Partial<typeof allianceSnapshots.$inferInsert>]>([
    ["stale rows", { isFresh: false }],
    ["failed rows", { error: "v1 http 503" }],
  ])("is also missing with only %s, finished or killed", async (_, row) => {
    const c = await ran(READINGS);
    const [end] = await db.select().from(snapshots).where(ownRow("after", 2));
    await db
      .update(allianceSnapshots)
      .set(row)
      .where(eq(allianceSnapshots.snapshotId, end?.id as number));
    expect(await gapsAt(c, NEXT_DAY)).toEqual({ missingWindows: [2] });
    await leaveRunning("after", 2, utc("15:15"));
    c.ctx.publicCache.invalidate();
    expect(await gapsAt(c, NEXT_DAY)).toEqual({ missingWindows: [2] });
  });

  it("counts from the stored windows and SNAPSHOT_WINDOW_MIN, not from this schedule", async () => {
    const c = await ran([]);
    c.ctx.env = { ...c.ctx.env, SNAPSHOT_WINDOW_MIN: 20 };
    // Three windows. Window 2's Before is due 10 minutes after window 1's End, so it closes that End first.
    await db.delete(eventWindows);
    await db.insert(eventWindows).values([
      { eventId: c.event.id, n: 1, beforeAt: utc("06:00"), afterAt: utc("07:00") },
      { eventId: c.event.id, n: 2, beforeAt: utc("07:10"), afterAt: utc("08:00") },
      { eventId: c.event.id, n: 3, beforeAt: utc("10:00"), afterAt: utc("11:00") },
    ]);
    c.clock.now = utc("06:00");
    expect(await c.press("before")).toMatchObject({ summary: { status: "complete" } });
    for (const [now, missingWindows] of [
      [later("07:10", 0), [1]],
      [later("07:10", minutes(20)), [1]],
      [later("07:10", minutes(20) + 1), [1, 2]],
      [later("10:00", minutes(20)), [1, 2]],
      [later("10:00", minutes(20) + 1), [1, 2, 3]],
    ] as const) {
      expect(await gapsAt(c, later("07:10", -1))).toEqual({});
      expect(await gapsAt(c, now)).toEqual({ missingWindows });
    }
  });
});

describe("a late run that began in time, after a cached view", () => {
  it.each<[string, string[], string[]]>([
    ["first run", ["02:00", "02:45", "14:15"], []],
    ["retry", READINGS, ["15:15"]],
  ])("(%s) is not missing while it is live, and is once it fails", async (_, times, fails) => {
    const c = await ran(times, fails);
    const limit = later("15:15", LIMIT);
    expect(await gapsAt(c, later("15:15", LIMIT - 1))).toEqual({});
    const seen: Promise<Gaps>[] = [];
    c.ctx.v1.fetchAlliance = async () => {
      if (seen.length === 0) seen.push(gapsAt(c, new Date(limit.getTime() + 30_000)));
      await Promise.all(seen);
      return down();
    };
    c.clock.now = limit;
    expect(await c.press("after", { window: 2 })).toMatchObject({ summary: { status: "failed" } });
    expect(await Promise.all(seen)).toEqual([{}]);
    expect(await gapsAt(c, new Date(limit.getTime() + 31_000))).toEqual({ missingWindows: [2] });
  });

  it("is missing once it ends with nothing, even before its run clears the cache", async () => {
    const c = await ran(["02:00", "02:45", "14:15"]);
    expect(await gapsAt(c, later("15:15", LIMIT))).toEqual({});
    await db.insert(snapshots).values({
      eventId: c.event.id,
      phase: "after",
      windowN: 2,
      startedAt: later("15:15", LIMIT),
      status: "running",
    });
    expect(await gapsAt(c, later("15:15", LIMIT + 60_000))).toEqual({});
    await db.update(snapshots).set({ status: "failed" }).where(ownRow("after", 2));
    expect(await gapsAt(c, later("15:15", LIMIT + 61_000))).toEqual({ missingWindows: [2] });
  });

  it("also takes back an incomplete note, when only that one showed", async () => {
    const c = await ran(["02:00", "02:45"], ["02:45"], IDS[0]);
    expect(await gapsAt(c, later("02:45", LIMIT))).toEqual({});
    // A retry that began at the limit. Window 1's Start keeps its rows, so nothing is missing.
    c.clock.now = later("02:45", LIMIT + 1);
    expect(gapsIn((await sharedEvents())[0] ?? {})).toEqual({ partialWindows: [1] });
    await leaveRunning("after", 1, later("02:45", LIMIT));
    expect(await gapsAt(c, later("02:45", LIMIT + 2))).toEqual({});
  });

  it("takes its time before its reads, so a limit that passes during them says nothing yet", async () => {
    const c = await ran(["02:00", "02:45", "14:15"]);
    const read = c.ctx.publicCache.read;
    c.clock.now = later("15:15", LIMIT);
    c.ctx.publicCache.read = async (name, key, load) => {
      const value = await read(name, key, load);
      c.clock.now = later("15:15", LIMIT + 1);
      return value;
    };
    expect(gapsIn((await sharedEvents())[0] ?? {})).toEqual({});
  });

  it("is never missing when it stores its rows", async () => {
    const c = await ran(["02:00", "02:45", "14:15"]);
    expect(await gapsAt(c, later("15:15", LIMIT))).toEqual({});
    expect(await c.press("after", { window: 2 })).toMatchObject({
      summary: { status: "complete" },
    });
    expect(await gapsAt(c, later("15:15", LIMIT + 1))).toEqual({});
    expect(await gapsAt(c, NEXT_DAY)).toEqual({});
  });

  it("is missing 150 s after it began when it was killed", async () => {
    const c = await ran(["02:00", "02:45", "14:15"]);
    const limit = later("15:15", LIMIT);
    expect(await gapsAt(c, limit)).toEqual({});
    await db.insert(snapshots).values({
      eventId: c.event.id,
      phase: "after",
      windowN: 2,
      startedAt: limit,
      status: "running",
    });
    const end = limit.getTime() + RUN_STALE_AFTER_MS;
    expect(await gapsAt(c, new Date(limit.getTime() + 1))).toEqual({});
    expect(await gapsAt(c, new Date(end - 1))).toEqual({});
    expect(await gapsAt(c, new Date(end))).toEqual({ missingWindows: [2] });
    expect(await gapsAt(c, NEXT_DAY)).toEqual({ missingWindows: [2] });
  });
});

describe("a reading without some alliances", () => {
  it.each<[string, string, Date, Gaps]>([
    ["window 1's End, until it closes", "02:45", later("02:45", LIMIT), {}],
    ["window 1's End, closed", "02:45", later("02:45", LIMIT + 1), { partialWindows: [1] }],
    ["window 2's Start, at once", "14:15", utc("14:16"), { partialWindows: [2] }],
    ["the event's End, which the page marks", "15:15", NEXT_DAY, {}],
  ])("%s", async (_, at, now, expected) => {
    const times = READINGS.slice(0, READINGS.indexOf(at) + 1);
    expect(await gapsAt(await ran(times, [at], IDS[0]), now)).toEqual(expected);
  });

  it("is still reported when window 2 is lost", async () => {
    const c = await ran(["02:00", "02:45"], ["02:45"], IDS[0]);
    expect(await gapsAt(c, NEXT_DAY)).toEqual({ missingWindows: [2], partialWindows: [1] });
  });
});

describe("what it costs, and the copies that stay", () => {
  // At each change (a reading closes, and 150 s later) the first view fills that moment's shared read.
  it("adds a read to every view only in the 150 s after a lost reading closes", async () => {
    const c = await ran(["02:00", "02:45"]);
    c.clock.now = utc("14:15");
    await sharedEvents();
    const selects = vi.spyOn(db, "select");
    const readsAt = async (ms: number) => {
      selects.mockClear();
      c.clock.now = later("14:15", ms);
      await sharedEvents();
      return selects.mock.calls.filter(([fields]) => fields && "listed" in fields).length;
    };
    const closes = LIMIT + 1;
    expect([
      await readsAt(closes - 1),
      await readsAt(closes),
      await readsAt(closes + RUN_STALE_AFTER_MS - 1),
      await readsAt(closes + RUN_STALE_AFTER_MS),
      await readsAt(closes + RUN_STALE_AFTER_MS + 1),
    ]).toEqual([0, 2, 1, 1, 0]);
    selects.mockRestore();
  });

  it("shares the reread between views at the same time, and keeps none of it", async () => {
    const c = await ran(["02:00", "02:45"]);
    c.clock.now = later("14:15", LIMIT + 1);
    await sharedEvents();
    const opened = vi.spyOn(c.ctx, "openDb");
    await Promise.all(Array.from({ length: 50 }, () => sharedEvents()));
    expect(opened).toHaveBeenCalledTimes(1);
    await sharedEvents();
    expect(opened).toHaveBeenCalledTimes(2);
  });

  it("joins no read that began before another reading closed", async () => {
    const c = await ran(["02:00"]);
    c.ctx.env = { ...c.ctx.env, SNAPSHOT_WINDOW_MIN: 20 };
    // Window 2's Before closes 1 minute after window 1's After.
    await db
      .update(eventWindows)
      .set({ beforeAt: later("02:45", minutes(1)) })
      .where(eq(eventWindows.n, 2));
    c.ctx.publicCache.invalidate();
    const keys: (readonly number[])[] = [];
    const { join } = c.ctx.publicCache;
    c.ctx.publicCache.join = (name, key, load) => (keys.push(key), join(name, key, load));
    const closes = [
      later("02:45", minutes(1)).getTime(),
      later("02:45", minutes(21) + 1).getTime(),
    ];
    for (const at of closes) {
      c.clock.now = new Date(at);
      await sharedEvents();
    }
    expect(keys).toEqual(closes.map((at) => [at]));
  });

  it("refreshes an open page at the next change, not the last, of the events it shows", async () => {
    const [event] = await (async () => {
      const c = await ran(["02:00"]);
      c.clock.now = utc("02:10");
      return sharedEvents();
    })();
    if (!event) throw new Error("no event");
    const at = (hhmm: string) => ({ ...event, gapsChangeAt: utc(hhmm) });
    for (const list of [
      [at("09:00"), at("08:00")],
      [at("08:00"), at("09:00")],
    ]) {
      const html = await htmlOf(createElement(MissingWindows, { events: list, copy: en }));
      expect(html).toContain(`refresh ${utc("08:00").toISOString()}`);
      expect(html.split("refresh ")).toHaveLength(2);
    }
  });

  it("keeps no API copy that could outlive a change, and an open page refreshes at each one", async () => {
    const c = await ran(["02:00", "02:45"]);
    const closes = LIMIT + 1;
    for (const [ms, header, next] of [
      [closes - minutes(10) - 1, "public, s-maxage=300", closes],
      [closes - minutes(10), "no-store", closes],
      [closes, "no-store", closes + RUN_STALE_AFTER_MS],
      [closes + RUN_STALE_AFTER_MS, "public, s-maxage=300", minutes(60) + closes],
    ] as const) {
      c.clock.now = later("14:15", ms);
      for (const res of [await getList(), await getEvent(c.event.id)])
        expect(res.headers.get("Cache-Control")).toBe(header);
      expect(await pageHtml(c.event.id)).toContain(`refresh ${later("14:15", next).toISOString()}`);
    }
    c.clock.now = NEXT_DAY;
    expect((await getList()).headers.get("Cache-Control")).toBe("public, s-maxage=300");
    expect(await pageHtml(c.event.id)).not.toContain("refresh ");
  });

  it.each([0, 1])("says nothing of an event with %i stored windows", async (left) => {
    const c = await ran(["14:15"]);
    await db
      .delete(eventWindows)
      .where(left ? eq(eventWindows.n, 2) : eq(eventWindows.eventId, c.event.id));
    expect(await db.select().from(events)).toHaveLength(1);
    c.ctx.publicCache.invalidate();
    expect(await gapsAt(c, NEXT_DAY)).toEqual({});
  });
});

describe("every other page that shows the event", () => {
  it.each<[string, (eventId: number, uid: number) => Promise<Parameters<typeof prerender>[0]>]>([
    [
      "alliance in event",
      (id) =>
        AlliancePage({
          params: Promise.resolve({ id: String(id), unionId: String(IDS[0]) }),
          searchParams: Promise.resolve({}),
        }),
    ],
    [
      "alliance history",
      () =>
        HistoryPage({
          params: Promise.resolve({ unionId: String(IDS[0]) }),
          searchParams: Promise.resolve({}),
        }),
    ],
    [
      "player",
      (_, uid) =>
        PlayerPage({
          params: Promise.resolve({ uid: String(uid) }),
          searchParams: Promise.resolve({}),
        }),
    ],
    ["fight clock", () => FightClockPage({ searchParams: Promise.resolve({}) })],
  ])("%s says it", async (_, page) => {
    const c = await ran(["02:00", "02:45"], ["02:45"], IDS[0]);
    c.clock.now = NEXT_DAY;
    const [member] = await db.select({ uid: memberSnapshots.uid }).from(memberSnapshots);
    const html = await htmlOf(await page(c.event.id, member?.uid as number));
    expect(html).toContain(fill(en.status.windowsMissing, { n: "2" }));
    expect(html).toContain(fill(en.status.windowsPartial, { n: 1 }));
  });
});
