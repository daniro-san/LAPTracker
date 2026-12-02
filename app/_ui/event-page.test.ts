// The live section's shared cache (issue 327) and the event's shared reads (D143, issue 538) through the tick
// on PGlite, with the in-memory caches of lib/app-context.test-helpers.ts in place of Next's (which needs a
// Next request).
import { createElement } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { TEST_ENV, testContext } from "@/lib/app-context.test-helpers";
import { ago, fakeV1, minutes, roster } from "@/lib/collector.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { getEventDetail } from "@/lib/queries";
import { events } from "@/lib/schema";
import { runTick } from "@/lib/tick";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
// The Before's public message draws a picture (D58), seconds under load; not what these tests are about.
vi.mock("@/lib/event-image", () => ({ eventImage: async () => new Uint8Array([1]) }));
// The page's connection is closed in `after`, which needs a Next request; every war section's flag is on.
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => undefined,
}));
vi.mock("@/lib/flags", () => ({
  isOn: async () => true,
  flagsOf: async () => new Set(),
  killsGainsPaused: async () => false,
  pausedBy: () => false,
}));

/** Runs once, right after a loader has read its key: what is stored while its figures are read. */
const race = vi.hoisted(() => ({ store: null as (() => Promise<unknown>) | null }));
vi.mock("@/lib/queries/live", async (original) => {
  const live = await original<typeof import("@/lib/queries/live")>();
  return {
    ...live,
    readingKey: async (...args: Parameters<typeof live.readingKey>) => {
      const key = await live.readingKey(...args);
      const { store } = race;
      race.store = null;
      await store?.();
      return key;
    },
  };
});

const { loadAlliance } = await import("./alliance-page");
const { loadLaterStarts } = await import("./kills-context");
const { sharedStanding } = await import("./public-reads");
const { loadEventPage, loadProgress } = await import("./event-page");
const { LivePage } = await import("./LivePage");
const { readingKey } = await import("@/lib/queries/live");

// A Saturday with Before at 12:00 UTC and a sample every 15 minutes (as lib/samples.test.ts).
const KVK = { ...TEST_ENV, SNAPSHOT_AFTER: "16:15", SAMPLE_EVERY_MIN: 15 };
const utc = (hhmm: string) => new Date(`2026-11-07T${hhmm}:00Z`);
vi.setConfig({ testTimeout: 30_000 });

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

/** The tick at each time (20 s after it); returns the context and the event's id. */
async function ticked(times: string[]) {
  const t = testContext(db, KVK);
  holder.ctx = t.ctx;
  for (const hhmm of times) {
    t.clock.now = new Date(utc(hhmm).getTime() + 20_000);
    await runTick(t.ctx, db, "https://laptracker.test");
  }
  const [event] = await db.select({ id: events.id }).from(events);
  return { t, id: (event as { id: number }).id };
}

type Detail = NonNullable<Awaited<ReturnType<typeof getEventDetail>>>;
const detailOf = async (id: number) => (await getEventDetail(db, id)) as Detail;
const progressAt = async (id: number, hhmm: string) => loadProgress(await detailOf(id), utc(hhmm));

describe("loadProgress through the event cache", () => {
  it("reads the event's rows from the database once for two reads, and computes each at its own now", async () => {
    const { id } = await ticked(["12:00", "12:15"]);
    const selects = vi.spyOn(db, "select");
    const detail = await detailOf(id);
    selects.mockClear();

    const first = await loadProgress(detail, utc("12:16"));
    const second = await loadProgress(detail, utc("12:17"));

    // The first read's four (the rows, the event, its windows and its alliances); the second reads nothing.
    expect(selects).toHaveBeenCalledTimes(4);
    expect(second?.readings).toBe(1);
    expect(second?.standings).toEqual(first?.standings);
    expect([first?.asOf, second?.asOf]).toEqual([utc("12:16"), utc("12:17")]);
    selects.mockRestore();
  });

  it("drops the entry when the tick stores a sample, so the next read shows it", async () => {
    const { t, id } = await ticked(["12:00", "12:15"]);
    expect((await progressAt(id, "12:16"))?.readings).toBe(1);

    t.clock.now = new Date(utc("12:30").getTime() + 20_000);
    expect((await runTick(t.ctx, db, "https://laptracker.test")).kind).toBe("sample");

    expect((await progressAt(id, "12:31"))?.readings).toBe(2);
  });
});

describe("loadEventPage through the public cache (D143, issue 538)", () => {
  it("reads the event once for two views, and the first view after a sample shows it", async () => {
    const { t, id } = await ticked(["12:00", "12:15"]);
    const selects = vi.spyOn(db, "select");
    const first = await loadEventPage(id);
    selects.mockClear();

    const second = await loadEventPage(id);
    expect(selects).not.toHaveBeenCalled();
    expect(second).toEqual(first);
    expect(second.page?.ranks).toBeInstanceOf(Map);
    expect(first.page?.turnout).toBeNull();

    // The 12:30 sample: every member with kills gained 50.
    t.clock.now = new Date(utc("12:30").getTime() + 20_000);
    t.ctx.v1 = fakeV1((uid) => {
      const r = roster(uid, ago(t.clock.now, minutes(1)));
      return { ...r, members: r.members.map((m) => ({ ...m, kills: m.kills && m.kills + 50 })) };
    });
    expect((await runTick(t.ctx, db, "https://laptracker.test")).kind).toBe("sample");

    const after = await loadEventPage(id);
    expect(after.page?.turnout?.soFar).toBe(true);
    expect(after.page?.turnout?.withKills[0]?.gainers).toBe(2);
    selects.mockRestore();
  });

  it("gives EventView its newest reading as a prop: `key` in the spread data would be React's", async () => {
    const { id } = await ticked(["12:00", "12:15"]);
    const { page } = await loadEventPage(id);
    // As `/` and `/events/[id]` do: a React key that changed with each reading replaced the whole page.
    const element = createElement("main", { ...(page as object) });
    expect(element.key).toBeNull();
    expect(page?.reading).toBe(await readingKey(db, id));
  });

  it("answers an id that is not a public event from the shared list, with no read of its own", async () => {
    const { id } = await ticked(["12:00"]);
    await loadEventPage(id);
    const selects = vi.spyOn(db, "select");

    expect((await loadEventPage(id + 1000)).page).toBeNull();
    expect(selects).not.toHaveBeenCalled();
    selects.mockRestore();
  });
});

describe("the event's alliance page through the public cache (D143, issue 1141)", () => {
  it("reads its rows once for two views, and the first view after a sample shows it", async () => {
    const { t, id } = await ticked(["12:00", "12:15"]);
    const unionId = (await detailOf(id)).snapshots[0]?.alliances[0]?.unionId ?? 0;
    // What a view of the page reads: its rows, "Standing over time" and the later windows' Starts.
    const view = () =>
      Promise.all([loadAlliance(id, unionId), sharedStanding(t.clock.now), loadLaterStarts(id)]);
    const selects = vi.spyOn(db, "select");
    const [first] = await view();
    selects.mockClear();

    const [second] = await view();
    expect(selects).not.toHaveBeenCalled();
    expect(second).toEqual(first);
    expect(second?.detail.rolesBefore).toBeInstanceOf(Map);
    expect(first?.soFar?.at).toEqual(utc("12:15"));

    t.clock.now = new Date(utc("12:30").getTime() + 20_000);
    expect((await runTick(t.ctx, db, "https://laptracker.test")).kind).toBe("sample");
    expect((await loadAlliance(id, unionId))?.soFar?.at).toEqual(utc("12:30"));
    selects.mockRestore();
  });
});

describe("a reading stored between two reads of one page (PR 945 review)", () => {
  /** Two readings, then a tick at `hhmm` that runs while a page's figures are read. */
  async function racing(hhmm: string) {
    const { t, id } = await ticked(["12:00", "12:15"]);
    const unionId = (await detailOf(id)).snapshots[0]?.alliances[0]?.unionId ?? 0;
    race.store = async () => {
      t.clock.now = new Date(utc(hhmm).getTime() + 20_000);
      await runTick(t.ctx, db, "https://laptracker.test");
    };
    return { t, id, unionId };
  }
  /** The key an open alliance page holds; undefined when it does not ask. */
  function asksWith(data: Awaited<ReturnType<typeof loadAlliance>>) {
    if (!data?.live) return undefined;
    const { progress } = data.live;
    const ends = [false, data.detail.after !== null];
    return LivePage({ eventId: 1, progress, keys: [data.key], ends })?.props.reading;
  }

  it("a sample: the event page and the alliance page refresh on the first answer", async () => {
    const one = await racing("12:30");
    const { page } = await loadEventPage(one.id);
    const progress = await loadProgress(await detailOf(one.id), one.t.clock.now);
    expect([progress?.readings, progress?.key === page?.reading]).toEqual([2, false]);
    const keys = [page?.reading ?? null];
    expect(LivePage({ eventId: one.id, progress, keys, ends: [false] })?.props.reading).toBeNull();

    await truncateAll(db);
    const two = await racing("12:30");
    expect(asksWith(await loadAlliance(two.id, two.unionId))).toBeNull();
    const next = await loadAlliance(two.id, two.unionId);
    expect(asksWith(next)).toBe(next?.key);
  });

  // 16:15 server time (UTC-2).
  it("the End: a page whose event list has none asks again, and the next view is done", async () => {
    const { id, unionId } = await racing("18:15");
    const data = await loadAlliance(id, unionId);
    expect([data?.detail.after !== null, data?.live?.soFar, data?.soFar]).toEqual([
      true,
      false,
      null,
    ]);
    expect(asksWith(data)).toBeNull();
    expect(asksWith(await loadAlliance(id, unionId))).toBeUndefined();
  });
});
