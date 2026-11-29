// Test-only: what every reader says about an event's windows (D160), for MissingWindows.test.ts and
// killed-windows.test.ts. Each of them mocks the app context with `holder`, and what a page needs of Next.
import { and, eq, inArray } from "drizzle-orm";
import { prerender } from "react-dom/static";
import { expect } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { request } from "@/lib/app-context.test-helpers";
import { chaos, utc } from "@/lib/chaos.test-helpers";
import { IDS, minutes } from "@/lib/collector.test-helpers";
import { en } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { recentWindowGaps } from "@/lib/queries/admin-page";
import { setTracked } from "@/lib/rerun.test-helpers";
import { allianceSnapshots, memberSnapshots, snapshots } from "@/lib/schema";
import { fill } from "@/lib/words";

/** The context the mocked `getAppContext` gives. */
export const holder: { ctx: AppContext | null } = { ctx: null };

let db: Db;
export const useTestDb = async () => (db = await openTestDb());
export async function resetEvents() {
  await truncateAll(db);
  await setTracked(db, "2026-12-04", IDS);
}

export type Chaos = Awaited<ReturnType<typeof chaos>>;
export type Gaps = { missingWindows?: number[]; partialWindows?: number[] };
export const LIMIT = minutes(45);
export const READINGS = ["02:00", "02:45", "14:15", "15:15"];
export const NEXT_DAY = new Date(utc("15:15").getTime() + minutes(24 * 60));
export const down = () => Promise.reject(new Error("down"));
export const later = (hhmm: string, ms: number) => new Date(utc(hhmm).getTime() + ms);
export const gapsIn = ({ missingWindows, partialWindows }: Gaps): Gaps => ({
  ...(missingWindows && { missingWindows }),
  ...(partialWindows && { partialWindows }),
});

/** The event after a tick at each time; at the times in `fails`, every read (or `only`'s) fails. */
export async function ran(times: string[], fails: string[] = [], only?: number) {
  const c = await chaos(db, "02:00");
  holder.ctx = c.ctx;
  const good = c.ctx.v1.fetchAlliance;
  for (const time of times) {
    c.ctx.v1.fetchAlliance = (id, ...rest) =>
      fails.includes(time) && (only === undefined || id === only) ? down() : good(id, ...rest);
    await c.tickAt(time);
  }
  c.ctx.v1.fetchAlliance = good;
  return c;
}

export const getList = async () =>
  (await import("@/app/api/events/route")).GET(request("/api/events", { method: "GET" }));
export const getEvent = async (id: number) =>
  (await import("@/app/api/events/[id]/route")).GET(
    request(`/api/events/${id}`, { method: "GET" }),
    {
      params: Promise.resolve({ id: String(id) }),
    },
  );

export const htmlOf = async (page: Parameters<typeof prerender>[0]) =>
  new Response((await prerender(page)).prelude).text();

/** The event page, from its cached reads. */
export async function pageHtml(id: number) {
  const { loadEventPage } = await import("./event-page");
  const { EventView } = await import("./EventView");
  const { events: listed, homeId, page } = await loadEventPage(id);
  if (!page) throw new Error("no page");
  const drill = { path: `/events/${id}`, interval: undefined };
  return htmlOf(await EventView({ events: listed, homeId, drill, ...page }));
}

/** What every reader says at `now`: they must agree. */
export async function gapsAt(c: Chaos, now: Date): Promise<Gaps> {
  c.clock.now = now;
  const { id } = c.event;
  const pick = (list: readonly ({ id: number } & Gaps)[]) => {
    const found = list.find((e) => e.id === id);
    if (!found) throw new Error("event not listed");
    return gapsIn(found);
  };
  const { sharedEvents } = await import("./public-reads");
  const { loadFightClock } = await import("./event-page");
  const cached = pick(await sharedEvents());
  const html = await pageHtml(id);
  const [admin] = await recentWindowGaps(db, now, c.ctx.env.SNAPSHOT_WINDOW_MIN);
  const list = (await (await getList()).json()) as { events: ({ id: number } & Gaps)[] };
  const one = (await (await getEvent(id)).json()) as { event: Gaps };
  expect(JSON.stringify([list, one])).not.toMatch(/windowReads|gapsChangeAt/);
  expect({
    admin: gapsIn(admin ?? {}),
    clock: pick((await loadFightClock()).events),
    list: pick(list.events),
    one: gapsIn(one.event),
  }).toEqual({ admin: cached, clock: cached, list: cached, one: cached });
  const { windowsMissing, windowsPartial } = en.status;
  if (cached.missingWindows)
    expect(html).toContain(fill(windowsMissing, { n: cached.missingWindows.join(", ") }));
  else expect(html).not.toContain(windowsMissing.split("{n}")[1]);
  // One line for each window.
  const partial = cached.partialWindows ?? [];
  for (const n of partial) expect(html).toContain(fill(windowsPartial, { n }));
  expect(html.split(windowsPartial.split("{n}")[1] as string)).toHaveLength(partial.length + 1);
  expect(partial.filter((n) => cached.missingWindows?.includes(n))).toEqual([]);
  return cached;
}

export type Phase = "before" | "after";
export const ownRow = (phase: Phase, n: number) =>
  and(eq(snapshots.phase, phase), eq(snapshots.windowN, n));

/** Deletes the reading's rows, or only those of `unionIds`, as a re-run does before it reads. */
export async function dropRows(phase: Phase, n: number, unionIds?: readonly number[]) {
  const rows = await db
    .select({ id: allianceSnapshots.id })
    .from(allianceSnapshots)
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .where(and(ownRow(phase, n), unionIds && inArray(allianceSnapshots.unionId, [...unionIds])));
  const ids = rows.map((r) => r.id);
  await db.delete(memberSnapshots).where(inArray(memberSnapshots.allianceSnapshotId, ids));
  await db.delete(allianceSnapshots).where(inArray(allianceSnapshots.id, ids));
}

/** Leaves the reading `running` since `startedAt`, as a killed run does: nothing clears the cache. */
export const leaveRunning = (phase: Phase, n: number, startedAt: Date) =>
  db
    .update(snapshots)
    .set({ status: "running", finishedAt: null, startedAt })
    .where(ownRow(phase, n));
