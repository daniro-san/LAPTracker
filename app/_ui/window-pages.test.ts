// What the real pages pass to their parts for an event with two windows, on PGlite (#957's review): each page
// is rendered whole, so a line lost in it fails here. Figures: window-gap.test-helpers.
import { prerender } from "react-dom/static";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { TEST_ENV, testContext } from "@/lib/app-context.test-helpers";
import { en } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { textOf } from "@/lib/html.test-helpers";
import { allianceSnapshots } from "@/lib/schema";
import { fill } from "@/lib/words";

import {
  dateReadings,
  seedNextWeek,
  seedWindows,
  still,
  viewsFor,
  type Options,
} from "./window-gap.test-helpers";

// This file covers the rule kept behind D173's switch while it is off (lib/kills-switch.ts). Its fixtures carry
// no event list or newer tracker times, so with the switch on their kills gains are unknown, as D173 intends;
// the figures with it on are tested in app/_ui/event-gains*.test.ts and lib/queries/kvk.test.ts.
vi.mock("@/lib/kills-switch", () => ({ D173_FIGURES_ON: false, KILLS_GAINS_PAUSED: false }));

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null, off: new Set<string>() }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
vi.mock("@/lib/env", async (original) => ({
  ...(await original<typeof import("@/lib/env")>()),
  getEnv: () => TEST_ENV,
}));
vi.mock("@/lib/flags", () => ({
  isOn: async (flag: string) => !holder.off.has(flag),
  killsGainsPaused: async () => false,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(),
}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => undefined,
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  usePathname: () => "/",
  useRouter: () => ({ refresh: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("./SiteHeader", () => ({ SiteHeader: () => null }));
vi.mock("./SiteFooter", () => ({ SiteFooter: () => null }));

const { default: PlayerPage } = await import("@/app/(pages)/players/[uid]/page");
const { default: EventPage } = await import("@/app/(pages)/events/[id]/page");
const { default: AlliancePage } =
  await import("@/app/(pages)/events/[id]/alliances/[unionId]/page");
const { default: FightClockPage } = await import("@/app/(pages)/events/fight-clock/page");

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  holder.ctx = testContext(db, { ...TEST_ENV, SAMPLE_EVERY_MIN: 15 }).ctx;
  holder.off.clear();
});

type Search = Record<string, string>;
const htmlOf = async (node: Parameters<typeof prerender>[0]) =>
  new Response((await prerender(node)).prelude).text();
const eventPage = async (id: number, search: Search = {}) =>
  htmlOf(
    await EventPage({
      params: Promise.resolve({ id: String(id) }),
      searchParams: Promise.resolve(search),
    }),
  );
const alliancePage = async (id: number, unionId: number, search: Search) =>
  htmlOf(
    await AlliancePage({
      params: Promise.resolve({ id: String(id), unionId: String(unionId) }),
      searchParams: Promise.resolve(search),
    }),
  );
/** The text from the element with this id to the end of its section. */
const sectionOf = (html: string, id: string) => {
  const from = html.indexOf(`id="${id}"`);
  expect(from, `the page has #${id}`).toBeGreaterThan(-1);
  return textOf(html.slice(html.indexOf(">", from) + 1, html.indexOf("</section>", from)));
};
async function seed(o: Options) {
  const id = await seedWindows(db, o);
  await dateReadings(db);
  return id;
}

const playerDays = async () => {
  const params = Promise.resolve({ uid: "11" });
  const html = await htmlOf(await PlayerPage({ params, searchParams: Promise.resolve({}) }));
  return sectionOf(html, "days");
};

it.each<[string, Options, string]>([
  ["Start", {}, "1,234"],
  ["End", { skip: ["02:00"] }, "1,241"],
])(
  "the player page keeps a one-window event's %s change since a two-window event's Start",
  async (_, o, gain) => {
    await seed({ rosters: still, upTo: "02:15" });
    await seedNextWeek(db, o);
    const days = await playerDays();
    expect(days).toContain(gain);
    expect(days).not.toContain(en.killsRange.windows);
  },
);

it.each([false, true])(
  "the player page hides the End's change and what is not counted between windows (one window: %s)",
  async (oneWindow) => {
    await seed({ rosters: still, oneWindow });
    const page = await PlayerPage({
      params: Promise.resolve({ uid: "11" }),
      searchParams: Promise.resolve({}),
    });
    const html = await htmlOf(page);
    const days = sectionOf(html, "days");
    // The End is the only line with a reading before it.
    expect(days).toContain(en.status.end);
    expect(/[▲▼]/.test(days)).toBe(oneWindow);
    expect(days.includes(en.killsRange.windows)).toBe(!oneWindow);
    expect(sectionOf(html, "through").includes(en.history.throughNote)).toBe(oneWindow);
  },
);

describe("the event page", () => {
  const reason = en.ledger.carriedWindows;

  it("says why there is no kill share, only while its flag is on", async () => {
    const id = await seed({ rosters: still });
    expect(textOf(await eventPage(id))).toContain(reason);
    holder.off.add("kill-vs-might");
    expect(textOf(await eventPage(id))).not.toContain(reason);
  });

  it("has no such reason with one window", async () => {
    const id = await seed({ rosters: still, oneWindow: true });
    const text = textOf(await eventPage(id));
    expect(text).toContain(en.ledger.carried);
    expect(text).not.toContain(reason);
  });
});

it("the fight clock's split counts and names the alliances left out", async () => {
  // Every read of alliance 3 failed.
  const times = ["02:00", "02:15", "02:30", "02:45", "14:15", "14:30", "14:45", "15:00", "15:15"];
  const id = await seed({
    rosters: () => ({ ...still(), 3: [31] }),
    listed: [1, 2, 3],
    failed: times.map((t) => `${t}:3`),
  });
  await db.update(allianceSnapshots).set({ name: "Named" });
  const pulse = await viewsFor(() => db).clockOf(id);
  const slot = pulse?.clock?.slots.find((s) => s.state === "moved");
  const search = { event: String(id), at: String(slot?.minute) };
  const page = await FightClockPage({ searchParams: Promise.resolve(search) });
  const text = textOf(await htmlOf(page));
  expect(text).toContain(fill(en.ledger.splitCounted, { n: 2, total: 3 }));
  expect(text).toContain(fill(en.ledger.noTotal, { list: "[T3] Named" }));
});

describe("members that Kills by time does not count", () => {
  const c = en.killsRange;
  const across = { kills_from: "start", kills_to: "2026-12-05T15:00Z" };
  const inside = { kills_from: "start", kills_to: "2026-12-05T02:15Z" };
  const list = (id: number, unionId: number, range: Search) =>
    alliancePage(id, unionId, { sort: "killsDelta", ...range });
  /** The names of the list that starts after `head`, each with its "—". */
  const namesAfter = (html: string, head: string) => {
    const from = html.indexOf(head);
    expect(from, `the page has ${head}`).toBeGreaterThan(-1);
    const rows = textOf(html.slice(from + head.length, html.indexOf("</ul>", from)));
    return [...rows.matchAll(/(\d+) (?:\[T\d\] )?—/g)].map((m) => Number(m[1]));
  };
  const names = (html: string, heading: string) => namesAfter(html, `>${heading}</h3>`);
  const serverNames = (html: string, count: string) => namesAfter(html, `>${count}</summary>`);
  const noReason = (html: string, n: number) => {
    const text = textOf(html);
    for (const no of [en.fresh.missing, c.unpaired, c.allFights, fill(c.notCounted, { n })])
      expect(text).not.toContain(no);
    expect(text).not.toContain("left or joined");
  };

  it("are Not counted across windows, with no reason, in each list's own terms", async () => {
    const id = await seed({
      rosters: (t) => ({
        1: [
          11,
          // Only at the later reading, and only at the earlier one.
          ...(t > "14:15" ? [13] : []),
          ...(t === "02:00" ? [14] : []),
          // At both, with known kills, but not at window 1's After. Window 2's gain alone would be known.
          ...(t === "02:45" ? [] : [15]),
          // At each one, but with unknown kills between the windows.
          16,
          // In alliance 2 until the second window.
          ...(t > "14:00" ? [24] : []),
        ],
        2: [21, ...(t < "14:00" ? [24] : [])],
      }),
      noKills: ["02:45:16", "14:15:16"],
    });
    const server = await eventPage(id, across);
    expect(serverNames(server, `${c.left} (4)`)).toEqual([13, 14, 15, 16]);
    // 24 has a gain on the server's list, whichever alliance it was in.
    expect(sectionOf(server, "kills-by-time")).toMatch(/\b24 \[ ?T1 ?\] \+ ?77\b/);
    noReason(sectionOf(server, "kills-by-time"), 4);

    const one = await list(id, 1, across);
    expect(textOf(one)).toContain(`${c.left} (5)`);
    expect(names(one, c.left)).toEqual([13, 14, 15, 16, 24]);
    noReason(sectionOf(one, "members"), 5);
    const two = await list(id, 2, across);
    expect(textOf(two)).toContain(`${c.left} (1)`);
    expect(names(two, c.left)).toEqual([24]);
    noReason(sectionOf(two, "members"), 1);
  });

  it("are Not counted inside a window when their kills are unknown", async () => {
    const id = await seed({ rosters: still, noKills: ["02:15:12"] });
    const server = await eventPage(id, inside);
    expect(serverNames(server, `${c.left} (1)`)).toEqual([12]);
    noReason(sectionOf(server, "kills-by-time"), 1);
    const one = await list(id, 1, inside);
    expect(names(one, c.left)).toEqual([12]);
    noReason(sectionOf(one, "members"), 1);
  });

  it("keep both texts with one window", async () => {
    const id = await seed({
      rosters: (t) => ({ 1: t === "02:00" ? [11, 14] : [11] }),
      oneWindow: true,
    });
    const why = fill(c.notCounted, { n: 1 });
    const server = await eventPage(id, inside);
    expect(serverNames(server, why)).toEqual([14]);
    const one = await list(id, 1, inside);
    expect(names(one, c.unpaired)).toEqual([14]);
    for (const text of [sectionOf(server, "kills-by-time"), sectionOf(one, "members")]) {
      expect(text).toContain(why);
      expect(text).toContain(c.allFights);
      expect(text).not.toContain(c.left);
    }
  });
});
