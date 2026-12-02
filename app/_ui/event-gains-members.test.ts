// D173 (issue 929, PR D3), with `D173_FIGURES_ON` forced on and off: Biggest changes' Members tabs take
// lib/kills.ts's members for the same readings: across the server on the event page, and the alliance's own
// list on its page, whose places are among its members at both readings when the readings can't be compared.
// Someone who changed alliance keeps a marked gain. Off, every figure is today's. Invented events on PGlite.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { testContext } from "@/lib/app-context.test-helpers";
import { copy } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { textOf } from "@/lib/html.test-helpers";
import { ownMembers, topOf, type KillsMember, type KillsReading } from "@/lib/kills";
import { placeText } from "@/lib/kills-shown";
import { eventKills } from "@/lib/queries/kills";
import { storeEvent } from "@/lib/queries/kills.test-helpers";

import { DAY, READINGS } from "./event-gains.test-helpers";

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

const { loadEventPage } = await import("./event-page");
const { loadAlliance } = await import("./alliance-page");
const { memberScope, ownMemberScope } = await import("./mover-lists");
const { LocaleProvider } = await import("./LocaleProvider");
const { Movers } = await import("./Movers");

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

/** The Kills tab's rows as the page draws them: uid, place, gain and the changed-alliance mark. */
const shown = (lists: Parameters<typeof memberScope>[0], notes?: Record<string, string>) => {
  const scope = memberScope(lists, null, undefined, notes);
  return {
    rows: scope.lists.killsGains?.map((m) => [
      Number(m.key),
      m.rank.n,
      m.delta,
      m.switched === true,
    ]),
    note: scope.notes?.killsGains,
  };
};

type Alliance = NonNullable<Awaited<ReturnType<typeof loadAlliance>>>;

/** The alliance page's Kills tab as drawn: the page's own scope (`ownMemberScope`), with only its Kills list,
 * so that tab is the one a server render shows. */
function drawnKills(page: Alliance) {
  const scope = ownMemberScope(page.movers, page.killsCovers, copy);
  const kills = { ...scope, lists: { killsGains: scope.lists.killsGains ?? [] } };
  return textOf(
    renderToStaticMarkup(
      createElement(LocaleProvider, {
        locale: "en",
        copy,
        children: createElement(Movers, { scopes: [kills] }),
      }),
    ),
  );
}

/** lib/kills.ts's own top list, in the same shape. */
const topRows = (members: readonly KillsMember[]) =>
  topOf(members, 5).map((m) => [
    m.uid,
    placeText(m.place ?? [0, 0]),
    m.gain,
    m.status === "switched",
  ]);

describe("Biggest changes' Members tabs on D173's kills gained", () => {
  it("rank every member by place across the server on the event page, a switcher marked", async () => {
    const { eventId } = await store(READINGS);
    const truth = await eventKills(db, eventId, "start", "end");
    const expected = topRows(truth?.members ?? []);
    // 14's unknown value has no limit, so places are ranges. 21 changed alliance; 13's 5M lifetime kills are
    // not a gain.
    expect(expected).toEqual([
      [11, "1–2", 100, false],
      [22, "2–3", 60, false],
      [31, "3–4", 30, false],
      [21, "4–5", 10, true],
    ]);
    const { page } = await loadEventPage(eventId);
    expect(shown(page?.movers.members ?? null).rows).toEqual(expected);
  });

  it("rank the alliance's own list on its page", async () => {
    const { eventId } = await store(READINGS);
    const end = await loadAlliance(eventId, 1);
    const truth = await eventKills(db, eventId, "start", "end");
    const own = truth && ownMembers(truth, 1);
    expect(own?.covers).toBe("to_list");
    expect(end?.killsCovers).toBe("to_list");
    expect(shown(end?.movers ?? null).rows).toEqual(topRows(own?.members ?? []));
    // The page draws the switcher 21's mark without the page's own tag (issue 901), and no line on who the
    // places are among.
    const text = end ? drawnKills(end) : "";
    expect(text).toMatch(/P21 · changed alliance/);
    expect(text).not.toContain("[T1]");
    expect(text).not.toContain("Places include only");
  });

  it("show each Kills row's might change from the same Start and End, none when unknown (issue 920)", async () => {
    // 11 was hit (−5.2M); 21's might is unknown at the Start.
    const mights: Record<string, Record<number, number | null>> = {
      start: { 11: 9_000_000, 21: null },
      end: { 11: 3_800_000 },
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
    const end = await loadAlliance(eventId, 1);
    const rows = ownMemberScope(end?.movers ?? null, end?.killsCovers, copy).lists.killsGains;
    expect(rows?.map((m) => [Number(m.key), m.might])).toEqual([
      [11, -5_200_000],
      [21, null],
    ]);
    const text = end ? drawnKills(end) : "";
    expect(text).toContain("Might − 5.20M 5,200,000");
    expect(text.match(/Might/g)).toHaveLength(1);
  });

  it("say who an alliance's places are among when the readings can't be compared", async () => {
    // While the event runs, alliance 3 missed the newest reading: alliance 1's places are only among its
    // members at both readings, so the switcher 21 has none, and the page says so.
    const live = await store(READINGS.slice(0, 3));
    const page = await loadAlliance(live.eventId, 1);
    expect(page?.killsCovers).toBe("both_lists");
    const scope = page && ownMemberScope(page.movers, page.killsCovers, copy);
    expect(scope?.notes?.killsGains).toBe(copy.ledger.killsBothLists);
    expect(page && drawnKills(page)).toContain(
      "Places include only members in this alliance at both readings.",
    );
    const note = scope?.notes;
    expect(shown(page?.movers ?? null, note)).toEqual({
      rows: [
        [11, "1", 80, false],
        [14, "2", 40, false],
      ],
      note: "Places include only members in this alliance at both readings.",
    });
    // Across the server the readings can't be compared: no places, so no list.
    const { page: event } = await loadEventPage(live.eventId);
    expect(shown(event?.movers.members ?? null).rows).toEqual([]);
  });

  it("keep today's Members tabs while the switch is off", async () => {
    holder.on = false;
    const { eventId } = await store(READINGS);
    const { page } = await loadEventPage(eventId);
    expect(shown(page?.movers.members ?? null).rows).toEqual([
      [11, 1, 100, false],
      [22, 2, 60, false],
      [31, 3, 30, false],
      [21, 4, 10, false],
    ]);
    const alliance = await loadAlliance(eventId, 1);
    expect(alliance?.killsCovers).toBeUndefined();
    expect(shown(alliance?.movers ?? null).rows).toEqual([
      [11, 1, 100, false],
      [21, 2, 10, false],
    ]);
  });
});
