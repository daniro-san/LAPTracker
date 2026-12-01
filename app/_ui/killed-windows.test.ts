// A run killed after it saved some or all of its rows (issue 951, D160 amendment 2026-11-29b): what every reader
// says, also from a cache, which a killed run never clears. The real tick, collector, readers, pages and routes
// on PGlite.
import { eq } from "drizzle-orm";
import { createElement } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { utc } from "@/lib/chaos.test-helpers";
import { IDS, minutes } from "@/lib/collector.test-helpers";
import { RUN_STALE_AFTER_MS } from "@/lib/compute";
import type { Db } from "@/lib/db";
import { rangeReads } from "@/lib/queries/kills-range";
import { events, snapshots } from "@/lib/schema";

import {
  dropRows,
  gapsAt,
  holder,
  later,
  leaveRunning,
  LIMIT,
  NEXT_DAY,
  ownRow,
  pageHtml,
  type Phase,
  ran,
  READINGS,
  resetEvents,
  useTestDb,
} from "./missing-windows.test-helpers";

// This file covers the rule kept behind D173's switch while it is off (lib/kills-switch.ts). Its fixtures carry
// no event list or newer tracker times, so with the switch on their kills gains are unknown, as D173 intends;
// the figures with it on are tested in app/_ui/event-gains*.test.ts and lib/queries/kvk.test.ts.
vi.mock("@/lib/kills-switch", () => ({ D173_FIGURES_ON: false, KILLS_GAINS_PAUSED: false }));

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

const { loadEventPage } = await import("./event-page");

vi.setConfig({ testTimeout: 60_000 });

let db: Db;
beforeAll(async () => {
  db = await useTestDb();
});
beforeEach(resetEvents);

describe("a run that was killed (D160)", () => {
  const each: [string, Phase, number, string][] = [
    ["window 1's Start", "before", 1, "02:00"],
    ["window 1's End", "after", 1, "02:45"],
    ["window 2's Start", "before", 2, "14:15"],
    ["window 2's End, the event's", "after", 2, "15:15"],
  ];
  it.each(
    each.flatMap(([name, phase, n, due]) =>
      (["no", "some", "all"] as const).map((saved) => ({ name, phase, n, due, saved })),
    ),
  )("$name, with $saved rows saved", async ({ phase, n, due, saved }) => {
    const c = await ran(READINGS);
    if (saved !== "all") await dropRows(phase, n, saved === "some" ? [IDS[0] as number] : IDS);
    // A finished run keeps its own rules.
    c.ctx.publicCache.invalidate();
    const finished = { no: { missingWindows: [n] }, some: { partialWindows: [n] }, all: {} }[saved];
    expect(await gapsAt(c, NEXT_DAY)).toEqual(
      saved === "some" && phase === "after" && n === 2 ? {} : finished,
    );
    // Began at the limit: nothing is said while it can still be live, then what it saved decides.
    const limit = later(due, LIMIT);
    await leaveRunning(phase, n, limit);
    c.ctx.publicCache.invalidate();
    const at = async (ms: number) => {
      const { missingWindows = [], partialWindows = [] } = await gapsAt(
        c,
        new Date(limit.getTime() + ms),
      );
      return [missingWindows.includes(n), partialWindows.includes(n)];
    };
    expect(await at(1)).toEqual([false, false]);
    expect(await at(RUN_STALE_AFTER_MS - 1)).toEqual([false, false]);
    const lost = [saved === "no", saved !== "no"];
    expect(await at(RUN_STALE_AFTER_MS)).toEqual(lost);
    expect(await at(RUN_STALE_AFTER_MS + 1)).toEqual(lost);
  });

  it("says nothing before the limit, however long ago it was killed", async () => {
    const c = await ran(READINGS);
    await leaveRunning("after", 2, utc("15:15"));
    c.ctx.publicCache.invalidate();
    expect(await gapsAt(c, later("15:15", LIMIT))).toEqual({});
    expect(await gapsAt(c, later("15:15", LIMIT + 1))).toEqual({ partialWindows: [2] });
  });

  it("is missing when its only fresh row is of an alliance not on the event's list", async () => {
    const c = await ran(READINGS);
    await dropRows("after", 2, IDS.slice(1));
    await db
      .update(events)
      .set({ allianceIds: IDS.slice(1) })
      .where(eq(events.id, c.event.id));
    for (const killed of [false, true]) {
      if (killed) await leaveRunning("after", 2, utc("15:15"));
      c.ctx.publicCache.invalidate();
      expect(await gapsAt(c, NEXT_DAY)).toEqual({ missingWindows: [2] });
    }
  });

  it("leaves both windows with a line of their own, and a lost window only called missing", async () => {
    const c = await ran(READINGS);
    await leaveRunning("after", 1, utc("02:45"));
    await leaveRunning("after", 2, utc("15:15"));
    c.ctx.publicCache.invalidate();
    expect(await gapsAt(c, NEXT_DAY)).toEqual({ partialWindows: [1, 2] });
    await dropRows("before", 2);
    c.ctx.publicCache.invalidate();
    expect(await gapsAt(c, NEXT_DAY)).toEqual({ missingWindows: [2], partialWindows: [1] });
  });

  it("stays the End once it has finished, while a run again leaves it running", async () => {
    const c = await ran(READINGS);
    const keys = async () => (await rangeReads(db, c.event.id))?.map((r) => r.key);
    expect(await keys()).toContain("end");
    await leaveRunning("after", 2, utc("15:15"));
    c.ctx.publicCache.invalidate();
    const { page } = await loadEventPage(c.event.id);
    expect(page?.detail.snapshots.find((s) => s.phase === "after")?.alliances).toHaveLength(
      IDS.length,
    );
    // A finished End that runs again stays the End (INVARIANT queries.end-finished-once, D173 point 5).
    expect(await keys()).toContain("end");
    expect(await gapsAt(c, NEXT_DAY)).toEqual({ partialWindows: [2] });
  });

  it.each([
    ["forced 40 minutes after it was due", minutes(40)],
    ["forced at the limit", LIMIT],
  ])("a complete End, cached, %s and killed with no rows", async (_, began) => {
    const c = await ran(READINGS);
    expect(await gapsAt(c, later("15:15", began - 1000))).toEqual({});
    await leaveRunning("after", 2, later("15:15", began));
    await dropRows("after", 2);
    const from = Math.max(LIMIT + 1, began + RUN_STALE_AFTER_MS);
    expect(await gapsAt(c, later("15:15", LIMIT))).toEqual({});
    expect(await gapsAt(c, later("15:15", from - 1))).toEqual({});
    expect(await gapsAt(c, later("15:15", from))).toEqual({ missingWindows: [2] });
    expect(await gapsAt(c, NEXT_DAY)).toEqual({ missingWindows: [2] });
  });

  it.each([0, minutes(44), LIMIT])(
    "a first End that began %i ms after it was due, after a cached view, and was killed with every row",
    async (began) => {
      const c = await ran(["02:00", "02:45", "14:15"]);
      expect(await gapsAt(c, later("15:15", began))).toEqual({});
      const clear = c.ctx.publicCache.invalidate;
      c.ctx.publicCache.invalidate = () => {};
      expect(await c.press("after", { window: 2 })).toMatchObject({ ok: true });
      c.ctx.publicCache.invalidate = clear;
      await leaveRunning("after", 2, later("15:15", began));
      const from = Math.max(LIMIT + 1, began + RUN_STALE_AFTER_MS);
      expect(await gapsAt(c, later("15:15", from - 1))).toEqual({});
      for (const ms of [from, LIMIT + RUN_STALE_AFTER_MS + 1, minutes(24 * 60)])
        expect(await gapsAt(c, later("15:15", ms))).toEqual({ partialWindows: [2] });
    },
  );

  it("an old list that another server stored while the End was running doesn't outlive its 150 s", async () => {
    const c = await ran(READINGS);
    const [end] = await db.select().from(snapshots).where(ownRow("after", 2));
    await leaveRunning("after", 2, later("15:15", 20_000));
    c.ctx.publicCache.invalidate();
    expect(await gapsAt(c, later("15:15", 60_000))).toEqual({});
    // It finished and cleared the cache before that list was stored.
    await db
      .update(snapshots)
      .set({ status: "complete", startedAt: end?.startedAt as Date, finishedAt: end?.finishedAt })
      .where(ownRow("after", 2));
    for (const ms of [LIMIT, LIMIT + 1, LIMIT + RUN_STALE_AFTER_MS + 1, minutes(24 * 60)])
      expect(await gapsAt(c, later("15:15", ms))).toEqual({});
  });

  it("names a killed window 1 End with every row saved on the event page, and no figure counts the gap", async () => {
    const c = await ran([]);
    // Each known member's kills: +7 in window 1, +500 between the windows, +3 in window 2.
    const added: Record<string, number> = { "02:00": 0, "02:45": 7, "14:15": 507, "15:15": 510 };
    const good = c.ctx.v1.fetchAlliance;
    for (const time of READINGS) {
      c.ctx.v1.fetchAlliance = async (...args) => {
        const a = await good(...args);
        const members = a.members.map((m) => ({
          ...m,
          kills: m.kills === null ? null : m.kills + (added[time] as number),
        }));
        const known = members.filter((m) => m.kills !== null);
        return { ...a, members, totalKills: known.reduce((t, m) => t + (m.kills as number), 0) };
      };
      await c.tickAt(time);
    }
    c.ctx.v1.fetchAlliance = good;
    await leaveRunning("after", 1, utc("02:45"));
    c.ctx.publicCache.invalidate();
    c.clock.now = NEXT_DAY;
    const text = (await pageHtml(c.event.id)).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(text).toContain(
      "A reading in window 1 is incomplete or was interrupted. Some figures can be blank or leave out part of the event.",
    );
    // Two known members each: 2 × (7 + 3). With the gap the change would be 1,006 to 1,020.
    expect(text.match(/Kills 1\.32K 1,320 ▲ \+ 20 20 \( \+6\.7% \)/g)).toHaveLength(IDS.length);
    expect(text).not.toMatch(/1,0(06|14|20)\b|\+ ?1\.0[0-2]K/);
  });
});
