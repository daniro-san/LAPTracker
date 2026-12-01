// D173 (issue 929, PR D4), with `D173_FIGURES_ON` forced on and off: the alliance page's Members list takes
// its ± Kills and the ± Kills order from lib/kills.ts's own list of the alliance (`ownMembers`), for the same
// readings as the rest of the page. A joiner's lifetime kills, a leaver, an unknown value and a missed reading
// add nothing; someone who changed alliance keeps a marked gain. Off, every row is today's. Invented events on
// PGlite.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { testContext } from "@/lib/app-context.test-helpers";
import { copy } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { textOf } from "@/lib/html.test-helpers";
import { ownMembers, type KillsReading } from "@/lib/kills";
import { bothListsNote } from "@/lib/kills-shown";
import { eventKills } from "@/lib/queries/kills";
import { storeEvent } from "@/lib/queries/kills.test-helpers";

import { DAY, READINGS, row } from "./event-gains.test-helpers";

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
vi.mock("next/navigation", () => ({
  usePathname: () => "/events/1/alliances/1",
  useSearchParams: () => new URLSearchParams("sort=killsDelta"),
  useRouter: () => ({ replace: () => undefined }),
}));

const { loadAlliance } = await import("./alliance-page");
const { canChange } = await import("./alliance-totals");
const { LocaleProvider } = await import("./LocaleProvider");
const { canCompare, filterMembers, mightSteps, plainFilter, viewsOf, withKillsGains } =
  await import("./member-views");
const { MembersExplorer } = await import("./MembersExplorer");
const { toRow } = await import("./member-row");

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

type Loaded = NonNullable<Awaited<ReturnType<typeof loadAlliance>>>;

/** The list as EventMembers builds it from the page's data: the figures shown (so far, or stored). */
function listOf(data: Loaded) {
  const detail = data.soFar?.at ? data.soFar.detail : data.detail;
  const canDelta = data.soFar?.at ? data.soFar.change !== null : canChange(detail);
  const compared = canCompare(detail.membersBefore, detail.membersAfter);
  const members = withKillsGains(viewsOf(detail), data.ownKills);
  return { members, canDelta, compared };
}

/** The list sorted by ± Kills, most first, as the page draws each row's kills: uid, change, note, unknown. */
function killsRows(data: Loaded) {
  const { members, canDelta, compared } = listOf(data);
  const steps = mightSteps(members);
  const f = { ...plainFilter(steps), sort: "killsDelta" as const };
  const mode = { canDelta, compared, sort: f.sort };
  return filterMembers(members, f, steps, canDelta).map((m) => {
    const kills = toRow(m, mode, copy).metrics[1];
    return [m.uid, kills?.delta, kills?.base ?? null, kills?.note ?? "", kills?.unknown ?? ""];
  });
}

/** The list as drawn, sorted by ± Kills. */
function drawn(data: Loaded) {
  const { members, canDelta, compared } = listOf(data);
  return textOf(
    renderToStaticMarkup(
      createElement(LocaleProvider, {
        locale: "en",
        copy,
        children: createElement(MembersExplorer, {
          members,
          canDelta,
          compared,
          capacity: null,
          initial: { show: "", sort: "killsDelta", desc: true },
          range: null,
          windows: 1,
          killsNote: bothListsNote(data.ownKills?.covers, copy),
          reads: { from: "12:00", to: "14:00", soFar: false },
        }),
      }),
    ),
  );
}

describe("the Members list's ± Kills on D173's kills gained", () => {
  it("take each member's gain and the order from the alliance's own list", async () => {
    const { eventId } = await store(READINGS);
    const data = await loadAlliance(eventId, 1);
    const truth = await eventKills(db, eventId, "start", "end");
    const own = truth && ownMembers(truth, 1);
    expect(data?.ownKills).toEqual(own);
    // 11 stays (+100). 21 changed alliance and keeps a marked +10. 14's End value is unknown; 13's 5M
    // lifetime kills and the leaver 12 add nothing. No percent: the gain counts members, not the total. The
    // rest follow lib/kills.ts's order (by name), not a 0.
    const rows = data ? killsRows(data) : [];
    expect(rows).toEqual([
      [11, 100, null, "", ""],
      [21, 10, null, "changed alliance", ""],
      [12, null, null, "", ""],
      [13, null, null, "", ""],
      [14, null, null, "", "End unknown"],
    ]);
    expect(rows.map(([uid]) => uid)).toEqual(own?.members.map((m) => m.uid));
    expect(rows.map(([, gain]) => gain)).toEqual(own?.members.map((m) => m.gain));
  });

  it("say who the places are among while an alliance missed the newest reading", async () => {
    // Alliance 3 missed the newest sample: alliance 1's places are among its members at both readings, so the
    // switcher 21 comes after them, still with a marked gain, and the list says so.
    const { eventId } = await store(READINGS.slice(0, 3));
    const data = await loadAlliance(eventId, 1);
    expect(data?.ownKills?.covers).toBe("both_lists");
    expect(data && killsRows(data)).toEqual([
      [11, 80, null, "", ""],
      [14, 40, null, "", ""],
      [21, 8, null, "changed alliance", ""],
      [12, null, null, "", ""],
    ]);
    const text = data ? drawn(data) : "";
    expect(text).toContain("Places include only members in this alliance at both readings.");
    expect(text).toContain("changed alliance");
  });

  it("leave every ± Kills unknown across two windows, never the sum with the time between them", async () => {
    const two: KillsReading[] = [
      { ...(READINGS[0] as KillsReading), window: 1 },
      { key: "w1-end", window: 1, rows: [row(1, 44, [[11, 1010]]), row(2, 44, [[22, 701]])] },
      { key: "w2-start", window: 2, rows: [row(1, 600, [[11, 9000]]), row(2, 600, [[22, 900]])] },
      { key: "end", window: 2, rows: [row(1, 660, [[11, 9050]]), row(2, 660, [[22, 905]])] },
    ];
    const { eventId } = await store(two);
    const data = await loadAlliance(eventId, 1);
    expect(data?.ownKills).toEqual({ covers: null, members: [] });
    expect(data && killsRows(data).map(([uid, gain]) => [uid, gain])).toEqual([
      [11, null],
      [12, null],
      [14, null],
    ]);
  });

  it("keep today's list while the switch is off", async () => {
    holder.on = false;
    const { eventId } = await store(READINGS);
    const data = await loadAlliance(eventId, 1);
    expect(data?.ownKills).toBeUndefined();
    const { members } = data ? listOf(data) : { members: [] };
    expect(members).toEqual(data && viewsOf(data.detail));
    // Today: the change of each member in both lists, its percent of the Start's kills, and the unknown End
    // counted as 0 in the ± Kills order.
    expect(data && killsRows(data)).toEqual([
      [11, 100, 1000, "", ""],
      [14, null, 500, "", "End unknown · counted as 0"],
      [13, null, null, "", ""],
      [21, null, null, "", ""],
      [12, null, 2000, "", ""],
    ]);
    expect(data && drawn(data)).not.toContain("Places include only");
  });
});
