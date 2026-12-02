// D173 (issue 929, PR D5), with `D173_FIGURES_ON` forced on and off: Kills by time takes its gains, places,
// order and totals from lib/kills.ts for the two readings picked, on the event page's server list and an
// alliance's list. A joiner's lifetime kills, a leaver, an unknown value and a missed reading add nothing;
// someone who changed alliance keeps a marked gain. Its quick ranges follow PR C's shortcut rules. Off, every
// figure is today's. Invented events on PGlite.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { prerender } from "react-dom/static";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { testContext } from "@/lib/app-context.test-helpers";
import { copy } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { textOf } from "@/lib/html.test-helpers";
import { ownMembers, type KillsReading } from "@/lib/kills";
import type { RangeRead } from "@/lib/queries";
import { eventKills } from "@/lib/queries/kills";
import { killsRange } from "@/lib/queries/kills-range";
import { storeEvent } from "@/lib/queries/kills.test-helpers";

import { at, DAY, READINGS, row, slot } from "./event-gains.test-helpers";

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
vi.mock("@/lib/flags", async (original) => ({
  ...(await original<typeof import("@/lib/flags")>()),
  isOn: async () => false,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ "accept-language": "en" }),
}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => undefined,
}));
// The filters change the page in place (issue 939); nothing is tapped here.
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

const { ServerKillsByTime } = await import("./KillsByTime");
const { memberRange } = await import("./member-range");
const { sharedKillsRange, sharedRangeReads } = await import("./public-reads");
const { RangeMembers } = await import("./RangeMembers");
const { LocaleProvider } = await import("./LocaleProvider");
const { makeClock } = await import("./format");
const { choiceOf } = await import("./kills-range-choice");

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

const clock = makeClock("en", "UTC");
const store = (readings: readonly KillsReading[]) =>
  storeEvent(db, { day: DAY, expected: [1, 2, 3], readings });
const search = (from: string, to: string) => ({ kills_from: from, kills_to: to });

/** Two of the event's readings, as the picker has them. */
async function readsOf(eventId: number, keys: [string, string], unionId: number | null = null) {
  const reads = (await sharedRangeReads(eventId, unionId)) ?? [];
  const [from, to] = keys.map((k) => reads.find((r) => r.key === k));
  if (!from || !to) throw new Error("no such readings");
  return { reads, from, to };
}

/** The event page's section as drawn. */
async function drawnServer(eventId: number, from: string, to: string) {
  const path = `/events/${eventId}`;
  const node = await ServerKillsByTime({ eventId, path, search: search(from, to), clock, copy });
  return textOf(await new Response((await prerender(node)).prelude).text());
}

/** The alliance page's list over a range, ± Kills most first, as drawn. */
async function drawnAlliance(eventId: number, unionId: number, from: string, to: string) {
  const page = `/events/${eventId}/alliances/${unionId}`;
  const range = await memberRange(eventId, unionId, search(from, to), page, clock, copy);
  const data = range?.data;
  if (!range || !data) return { range, text: "" };
  const list = createElement(RangeMembers, {
    data,
    toLabel: range.choice.toLabel,
    sort: "killsDelta",
    desc: true,
    name: "",
    copy,
  });
  const children = list;
  const text = textOf(
    renderToStaticMarkup(createElement(LocaleProvider, { locale: "en", copy, children })),
  );
  return { range, text };
}

describe("Kills by time on D173's kills gained", () => {
  it("lists the server's members by lib/kills.ts's places, with its total, between any two readings", async () => {
    const { eventId } = await store(READINGS);
    const { from, to } = await readsOf(eventId, [slot(15), "end"]);
    const data = await sharedKillsRange(eventId, from, to, null);
    const truth = await eventKills(db, eventId, slot(15), "end");
    const known = truth?.members.filter((m) => m.gain !== null) ?? [];
    // 11 +60, 22 +50, 31 +25, and 21 +5 who changed alliance; 14's unknown End widens every place. The
    // leaver 12, the joiner 13 and 14 have no figure. The total leaves out the switcher: 135.
    expect(data.ranked.map((m) => [m.uid, m.kills, m.places, m.switched ?? false])).toEqual([
      [11, 60, [1, 2], false],
      [22, 50, [2, 3], false],
      [31, 25, [3, 4], false],
      [21, 5, [4, 5], true],
    ]);
    expect(data.ranked.map((m) => [m.uid, m.kills, m.places])).toEqual(
      known.map((m) => [m.uid, m.gain, m.place]),
    );
    expect(data.unpaired.map((m) => m.uid)).toEqual(
      truth?.members.filter((m) => m.gain === null).map((m) => m.uid),
    );
    expect([data.total, data.gains?.counted]).toEqual([truth?.server.gain, 3]);
    expect(data.total).toBe(135);
    const text = await drawnServer(eventId, slot(15), "end");
    expect(text).toContain("1–2 P11 [ T1 ] + 60");
    expect(text).toContain("4–5 P21 [ T1 ] changed alliance + 5");
    expect(text).toContain("Tracker data: 12:14 to 13:59");
  });

  it("show each member's might change from the same two readings under their kills, none when unknown (issue 920)", async () => {
    // 11 was hit at the End (−5.2M); 22's might is unknown at the End; the rest kept theirs.
    const mights: Record<string, Record<number, number | null>> = {
      [slot(15)]: { 11: 9_000_000, 22: 400 },
      end: { 11: 3_800_000, 22: null },
    };
    const readings = READINGS.map((r) => ({
      ...r,
      rows: r.rows.map((x) => ({
        ...x,
        members: x.members.map((m) => {
          const might = mights[r.key]?.[m.uid];
          return might === undefined ? m : { ...m, might };
        }),
      })),
    }));
    const { eventId } = await store(readings);
    const { from, to } = await readsOf(eventId, [slot(15), "end"]);
    const data = await sharedKillsRange(eventId, from, to, null);
    expect(data.ranked.map((m) => [m.uid, m.might])).toEqual([
      [11, -5_200_000],
      [22, null],
      [31, 0],
      [21, 0],
    ]);
    const text = await drawnServer(eventId, slot(15), "end");
    // Each number in its compact and exact spellings, as the Exact numbers switch picks one.
    expect(text).toContain("P11 [ T1 ] + 60 60 Might − 5.20M 5,200,000");
    expect(text).toContain("P22 [ T2 ] + 50 50 3–4");
    const { text: own } = await drawnAlliance(eventId, 1, slot(15), "end");
    expect(own).toContain("+ 60 60 Might − 5.20M 5,200,000");
  });

  it("show an alliance's own list with who its places are among while another alliance missed a reading", async () => {
    // Alliance 3 missed the 12:30 sample: alliance 1's places are among its members at both readings; the
    // switcher 21 keeps a marked +8 with no place, and its total is the alliance's own gain.
    const { eventId } = await store(READINGS);
    const { range, text } = await drawnAlliance(eventId, 1, "start", slot(30));
    const truth = await eventKills(db, eventId, "start", slot(30));
    const own = truth ? ownMembers(truth, 1) : null;
    const data = range?.data;
    if (!own || !data) throw new Error("no figures");
    expect(own.covers).toBe("both_lists");
    expect(data.rows.map((m) => [m.uid, m.kills, m.places, m.switched === true])).toEqual([
      [11, 80, [1, 1], false],
      [14, 40, [2, 2], false],
      [21, 8, null, true],
    ]);
    const known = own.members.filter((m) => m.gain !== null);
    expect(data.rows.map((m) => m.uid)).toEqual(known.map((m) => m.uid));
    expect([data.total, data.gains?.counted]).toEqual([120, 2]);
    expect(text).toContain("Places include only members in this alliance at both readings.");
    expect(text).toContain("540 P21 changed alliance Kills gained: + 8");
    expect(text).toContain("Not counted");
  });

  it("give no places or total when the alliances' data times are too far apart, and say why", async () => {
    // At 12:15, alliance 3's data is 8 minutes older than the others'.
    const apart = READINGS.map((r) =>
      r.key === slot(15)
        ? { ...r, rows: r.rows.map((x) => (x.unionId === 3 ? row(3, 6, [[31, 15]]) : x)) }
        : r,
    );
    const { eventId } = await store(apart);
    const { from, to } = await readsOf(eventId, [slot(15), "end"]);
    const data = await sharedKillsRange(eventId, from, to, null);
    expect(data.gains?.why).toEqual(["times_apart"]);
    expect(data.total).toBeNull();
    expect(data.ranked.every((m) => m.places === null)).toBe(true);
    const text = await drawnServer(eventId, slot(15), "end");
    expect(text).toContain("No places or total: the alliances' data is from different times.");
  });

  it("give no figures across two windows, never the sum with the time between them", async () => {
    const two: KillsReading[] = [
      READINGS[0] as KillsReading,
      { key: "w1-end", window: 1, rows: [row(1, 44, [[11, 1010]]), row(2, 44, [[22, 701]])] },
      { key: "w2-start", window: 2, rows: [row(1, 600, [[11, 9000]]), row(2, 600, [[22, 900]])] },
      { key: "end", window: 2, rows: [row(1, 660, [[11, 9050]]), row(2, 660, [[22, 905]])] },
    ];
    const { eventId } = await store(two);
    const { from, to } = await readsOf(eventId, ["start", "end"]);
    const data = await sharedKillsRange(eventId, from, to, null);
    expect([data.ranked, data.total]).toEqual([[], null]);
  });

  it("never show a sample's figures as the End's when the End has no usable row", async () => {
    // The End finished with every row failed: `end` resolves to the newest sample, 12:30.
    const failed = READINGS.map((r) =>
      r.key === "end" ? { ...r, rows: r.rows.map((x) => ({ ...x, error: "failed" })) } : r,
    );
    const { eventId } = await store(failed);
    expect((await eventKills(db, eventId, "start", "end"))?.to).toBe(slot(30));
    const { from, to } = await readsOf(eventId, ["start", "end"]);
    const data = await sharedKillsRange(eventId, from, to, null);
    expect([data.ranked, data.total]).toEqual([[], null]);
  });

  it("keep today's figures and picker while the switch is off", async () => {
    holder.on = false;
    const { eventId } = await store(READINGS);
    const { reads, from, to } = await readsOf(eventId, [slot(15), "end"]);
    expect(reads.some((r) => "tracker" in r || "late" in r)).toBe(false);
    const data = await sharedKillsRange(eventId, from, to, null);
    expect(data).toEqual(await killsRange(db, eventId, from, to));
    // Today: 14's unknown End leaves them out, the switcher counts in alliance 1, and the total adds him.
    expect(data.ranked.map((m) => [m.uid, m.kills, m.place])).toEqual([
      [11, 60, 1],
      [22, 50, 2],
      [31, 25, 3],
      [21, 5, 4],
    ]);
    expect(data.total).toBe(140);
    const text = await drawnServer(eventId, slot(15), "end");
    expect(text).not.toContain("changed alliance");
    expect(text).not.toContain("Tracker data");
  });
});

describe("Kills by time's quick ranges on D173's figures", () => {
  /** Readings at these minutes after 12:00: the Start, samples, the End; each with its tracker times. */
  function readings(
    list: [kind: RangeRead["kind"], minutes: number, tracker: number, late?: boolean][],
    on: boolean,
  ): RangeRead[] {
    return list.map(([kind, minutes, tracker, late], id) => ({
      key: kind === "before" ? "start" : kind === "after" ? "end" : slot(minutes),
      id,
      kind,
      at: new Date(at(minutes)),
      window: 1,
      usable: true,
      ...(on && { tracker: [at(tracker), at(tracker)] as const, late: late ?? false }),
    }));
  }
  const presetsOf = (reads: RangeRead[]) => {
    const [from, to] = [reads[0], reads.at(-1)];
    if (!from || !to) throw new Error("two readings");
    const { choice } = choiceOf(reads, { from, to, toKey: "end" }, null, null, clock, copy);
    return { presets: choice.presets.map((p) => [p.label, p.from, p.to]), choice };
  };
  // The End is planned at 14:15 and its tracker data is from 14:01; a sample every 15 minutes from 12:00.
  const LIST: [RangeRead["kind"], number, number][] = [
    ["before", 0, 0],
    ...[60, 75, 90, 105, 120].map((m) => ["sample", m, m] as [RangeRead["kind"], number, number]),
    ["after", 135, 121],
  ];

  it("measure the last hour by tracker times, and show the End's tracker times, never its run's", () => {
    const off = presetsOf(readings(LIST, false));
    const on = presetsOf(readings(LIST, true));
    expect(off.presets[0]).toEqual(["Last hour", slot(75), "end"]);
    expect(on.presets[0]).toEqual(["Last hour", slot(60), "end"]);
    expect(on.choice.span).toBe("Start · 12:00 to End · 14:01 (Server time)");
    expect(on.choice.tracker).toBe("Tracker data: 12:00 to 14:01 server time");
    expect(off.choice.span).toBe("Start · 12:00 to End · 14:15 (Server time)");
    expect(off.choice.tracker).toBeUndefined();
  });

  it("leave out a quick range that starts or ends at a sample whose every row is late", () => {
    const on = readings(LIST, true);
    const late = on.map((r) => (r.key === slot(60) ? { ...r, late: true } : r));
    expect(presetsOf(on).presets.map(([label]) => label)).toEqual(["Last hour", "Whole event"]);
    expect(presetsOf(late).presets.map(([label]) => label)).toEqual(["Whole event"]);
  });

  it("mark a stored sample late only when every row is more than 5 minutes from its slot", async () => {
    // At 12:15 one row is a minute early; at 12:30 both are 7 and 8 minutes early.
    const early = READINGS.map((r) =>
      r.key === slot(30)
        ? { ...r, rows: r.rows.map((x) => ({ ...x, at: at(x.unionId + 21) })) }
        : r,
    );
    const { eventId } = await store(early);
    const reads = (await sharedRangeReads(eventId, null)) ?? [];
    expect(reads.map((r) => [r.key, r.late])).toEqual([
      ["start", false],
      [slot(15), false],
      [slot(30), true],
      ["end", false],
    ]);
  });

  it("end the KvK's 12:00 to 16:00 range at a sample, never at an End read before 16:00", () => {
    const kvkAt = new Date(at(0));
    const list: [RangeRead["kind"], number, number][] = [
      ["before", -90, -90],
      ["sample", 0, 0],
      ["sample", 60, 60],
      ["sample", 195, 195],
      ["after", 200, 200],
    ];
    const range = (on: boolean) => {
      const reads = readings(list, on);
      const [from, to] = [reads[0], reads.at(-1)];
      if (!from || !to) throw new Error("two readings");
      const kvk = { at: kvkAt, to: new Date(at(240)) };
      const { choice } = choiceOf(reads, { from, to, toKey: "end" }, kvk, null, clock, copy);
      return choice.presets.find((p) => p.label.startsWith("12:00 →"));
    };
    expect(range(false)?.to).toBe("end");
    expect(range(true)?.to).toBe(slot(195));
  });
});
