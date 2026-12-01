// Events with two windows, on PGlite with the real readers (D15, D69 and D160 amendments of 2026-11-28, issue
// 954): each view says beside its totals that they may be incomplete, and its `*` counts who left inside a
// window. Figures: window-gap.test-helpers.
import { createElement, type ReactNode } from "react";
import { prerender } from "react-dom/static";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

import { en } from "@/lib/copy";
import { discordCopy } from "@/lib/copy-discord";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { textOf } from "@/lib/html.test-helpers";
import { allianceHistory, playerHistory } from "@/lib/queries";
import { compareEvents } from "@/lib/queries/compare";
import { rangeReads } from "@/lib/queries/kills-range";

import { AcrossEvents } from "./AcrossEvents";
import { totalsMetrics } from "./alliance-totals";
import { CompareTotals } from "./CompareTotals";
import { AllianceCompareCard, CompareWindowsNote } from "./EventCompare";
import { makeClock } from "./format";
import { allianceCard } from "./link-card-facts";
import { allianceScope } from "./mover-lists";
import { Movers } from "./Movers";
import { SplitMark } from "./SplitMark";
import type { StatMetric } from "./StatTable";
import { WhoFought } from "./WhoFought";
import {
  seedWindows,
  still,
  viewsFor,
  type Options,
  type Rosters,
} from "./window-gap.test-helpers";

// This file covers the rule kept behind D173's switch while it is off (lib/kills-switch.ts). Its fixtures carry
// no event list or newer tracker times, so with the switch on their kills gains are unknown, as D173 intends;
// the figures with it on are tested in app/_ui/event-gains*.test.ts and lib/queries/kvk.test.ts.
vi.mock("@/lib/kills-switch", () => ({ D173_FIGURES_ON: false, KILLS_GAINS_PAUSED: false }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ "accept-language": "en-GB" }),
}));

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const clock = makeClock("en-GB", "Etc/GMT+2");
const seed = (o?: Options) => seedWindows(db, o);
const { progressOf, clockOf, pageOf, rowsOf, allianceOf } = viewsFor(() => db);
const allOf = <T>(figures: Record<string, T>) => [...new Set(Object.values(figures))];

/** The text of markup with async components. */
async function pageText(node: ReactNode) {
  const { prelude } = await prerender(node);
  return textOf(await new Response(prelude).text());
}

/** Alliance 1's Across events. */
const historyText = async () =>
  pageText(await AcrossEvents({ unionId: 1, history: await allianceHistory(db, 1), clock }));

/** The `*` on alliance 1's might, in each place that shows it. */
async function marks(id: number) {
  const { detail, can } = await allianceOf(id);
  const { changes, movers } = await pageOf(id);
  const compared = await compareEvents(db, id, id);
  const r = compared?.alliances.find((a) => a.unionId === 1);
  if (!compared || !r) throw new Error("no comparison");
  const marked = (m: StatMetric | undefined) => Boolean(m?.memberMark || m?.split);
  const { mightLosses } = allianceScope(movers.alliances, id, changes, en).lists;
  const card = { r, data: compared, linked: false, clock, copy: en };
  return {
    ledger: marked((await rowsOf(id)).find((x) => x.unionId === 1)?.metrics[0]),
    summary: marked(totalsMetrics(detail, can, changes.get(1), en)[0]),
    movers: mightLosses?.find((m) => m.key === "1")?.mark === true,
    compare: (await pageText(createElement(AllianceCompareCard, card))).includes("*"),
    history: (await historyText()).includes("*"),
  };
}

it.each<[string, Rosters, boolean]>([
  ["between the windows only", { 1: [11, 13] }, false],
  ["inside window 2", { 1: [11, 12, 13] }, true],
])("marks a fall in might the same everywhere when 12 left %s", async (_, atStart2, mark) => {
  const rosters = (t: string): Rosters => {
    if (t < "14:00") return { 1: [11, 12, 13] };
    return t === "14:15" ? atStart2 : { 1: [11, 13] };
  };
  expect(allOf(await marks(await seed({ rosters })))).toEqual([mark]);
});

it("says beside every total, text and picture of several windows that it may be incomplete, and never with one", async () => {
  const flags = async (id: number) => {
    const { detail, turnout } = await pageOf(id);
    const reads = await rangeReads(db, id);
    return {
      detail: detail.several,
      compare: (await compareEvents(db, id, id))?.b.several,
      turnout: turnout?.several,
      progress: (await progressOf(id, "15:30"))?.several,
      clock: (await clockOf(id))?.several,
      killsByTime: reads?.[0]?.several,
      allianceHistory: (await allianceHistory(db, 1))[0]?.several,
      playerHistory: (await playerHistory(db, 11))?.rows[0]?.several,
      alliancePage: (await allianceOf(id)).detail.windows === 2 || undefined,
    };
  };
  const one = await seed({ rosters: still, oneWindow: true });
  expect(allOf(await flags(one))).toEqual([undefined]);
  await truncateAll(db);
  const id = await seed({ rosters: still });
  expect(allOf(await flags(id))).toEqual([true]);

  const note = en.killsRange.windows;
  const { turnout, detail } = await pageOf(id);
  const compared = await compareEvents(db, id, id);
  if (!turnout || !compared) throw new Error("no sections");
  const split = { joined: { n: 1, value: 1 }, left: { n: 0, value: 0 }, perWindow: true };
  const sections = [
    createElement(WhoFought, { eventId: id, lists: turnout }),
    createElement(Movers, { scopes: [], several: true }),
    createElement(SplitMark, { total: 1, split, name: "Kills" }),
    createElement(CompareTotals, { data: compared, clock, copy: en }),
  ];
  for (const section of sections) expect((await pageText(section)).split(note)).toHaveLength(2);
  expect((await historyText()).split(note)).toHaveLength(2);
  // Beside an event with one window, it names the event it is about.
  const { several, ...b } = compared.b;
  expect(several).toBe(true);
  const mixed = createElement(CompareWindowsNote, {
    data: {
      a: compared.a,
      b: { ...b, eventAtUtc: new Date("2026-11-28T14:00:00Z") },
    },
    clock,
    copy: en,
  });
  expect(await pageText(mixed)).toBe(`${clock.day(detail.eventAtUtc)}: ${note}`);

  const metrics = (await rowsOf(id))[0]?.metrics ?? [];
  const label = discordCopy.image.knownKills;
  const cardOf = (m: StatMetric[]) =>
    allianceCard({ tag: "T1", name: "", metrics: m, rank: 1 }, null, en, "en", true);
  const labels = cardOf(metrics).figures.map((f) => f.only);
  expect(labels).toEqual([undefined, label, undefined, undefined]);
  // An unknown kills change beside the might's is "—", with nothing to label.
  const unknown = cardOf(metrics.map((m, i) => (i === 1 ? { ...m, delta: null } : m)));
  expect(unknown.figures[1]).toMatchObject({ note: { text: "—" } });
  expect(unknown.figures[1]).not.toHaveProperty("only");
});
