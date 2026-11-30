// An alliance's member history around an event with two windows, on PGlite (D60, D160): no card ranks or
// shows changes that would read as the event's result while they count the time between the windows. Figures
// of the event's readings: window-gap.test-helpers.
import { eq } from "drizzle-orm";
import { createElement, type ComponentProps } from "react";
import { prerender } from "react-dom/static";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { TEST_ENV, request, testContext } from "@/lib/app-context.test-helpers";
import { en } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { textOf } from "@/lib/html.test-helpers";
import { memberHistory, memberHistoryCard, memberHistoryIndex } from "@/lib/queries";
import { dailyReads, dailyRosters, eventWindows } from "@/lib/schema";

import { makeClock } from "./format";
import { matchesFilter } from "./member-history";
import { HistoryCardView } from "./MemberHistory";
import { CardBody } from "./MemberHistoryBody";
import {
  dateReadings,
  killsOf,
  seedNextWeek,
  seedWindows,
  still,
  utc,
  type Options,
} from "./window-gap.test-helpers";

// The props a card gives its lazy contents, which load only in a browser. With `loaded`, the real contents
// start with that response instead of waiting for it.
const lazy = vi.hoisted(() => ({ props: [] as object[], loaded: null as object | null }));
vi.mock("react", async (original) => {
  const real = await original<typeof import("react")>();
  const useState = (first: unknown) => {
    const state = real.useState(first);
    const waiting = (first as { kind?: string } | null)?.kind === "waiting";
    return waiting && lazy.loaded ? [{ kind: "loaded", body: lazy.loaded }, state[1]] : state;
  };
  return { ...real, useState };
});
vi.mock("./MemberHistoryBody", async (original) => {
  const real = await original<typeof import("./MemberHistoryBody")>();
  const LazyCardBody = (props: ComponentProps<typeof real.LazyCardBody>) => {
    lazy.props.push(props);
    return lazy.loaded ? createElement(real.LazyCardBody, props) : null;
  };
  return { ...real, LazyCardBody };
});
vi.mock("./LocaleProvider", async (original) => ({
  ...(await original<typeof import("./LocaleProvider")>()),
  useCopy: () => en,
  useLocale: () => "en",
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ refresh: () => undefined }),
}));
// The page and the route themselves, on the test database. The site's and the alliance's heads are not theirs.
const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
vi.mock("@/lib/env", async (original) => ({
  ...(await original<typeof import("@/lib/env")>()),
  getEnv: () => TEST_ENV,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(),
}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => undefined,
}));
vi.mock("./SiteHeader", () => ({ SiteHeader: () => null }));
vi.mock("./SiteFooter", () => ({ SiteFooter: () => null }));
vi.mock("./AllianceHead", () => ({ AllianceHead: () => null }));

const { default: HistoryPage } = await import("@/app/(pages)/alliances/[unionId]/history/page");
const { GET } = await import("@/app/api/alliances/[unionId]/history/route");

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => {
  holder.ctx = testContext(db).ctx;
});
beforeEach(() => truncateAll(db));

const clock = makeClock("en-GB", "Etc/GMT+2");
const noChange = en.history.noChange;
const note = en.killsRange.windows;
const textIn = async (node: Parameters<typeof prerender>[0]) =>
  textOf(await new Response((await prerender(node)).prelude).text());

const FRIDAY = "2026-12-05T01:30";
const IN_GAP = "2026-12-05T09:00";
const SUNDAY = "2026-12-06T01:30";
const MONDAY = "2026-12-07T01:30";
const at = (iso: string) => new Date(`${iso}:00Z`);

/** A daily update of alliance 1, whose members have gained `gained` kills by then. */
async function daily(iso: string, gained: number, uids = [11, 12]) {
  // A day has one daily read, so the one in the gap has another day. The page never reads it.
  const readDay = iso === IN_GAP ? "2026-01-01" : iso.slice(0, 10);
  await db.insert(dailyReads).values({ day: readDay, startedAt: at(iso), status: "complete" });
  await db.insert(dailyRosters).values({
    readDay,
    unionId: 1,
    tag: "T1",
    memberCount: uids.length,
    sourceUpdatedAt: at(iso),
    isFresh: true,
    memberUids: uids,
    memberNames: uids.map(String),
    memberPower: uids.map((u) => u * 1_000_000),
    // 12 gains 10 more than 11 by Monday, so is ranked first there.
    memberKills: uids.map((u) => killsOf(u, gained) + (iso === MONDAY && u === 12 ? 10 : 0)),
  });
}

/** Daily updates around the event's readings, `days` of them; each reading's data has its run's time. */
async function seed(days: string[], o: Options = {}) {
  const gained = { [FRIDAY]: -5, [IN_GAP]: 500, [SUNDAY]: 1_100, [MONDAY]: 1_150 };
  for (const day of days) await daily(day, gained[day as keyof typeof gained]);
  await seedWindows(db, { rosters: still, ...o });
  await dateReadings(db);
}

/** `gains`: the kills changes between the two readings, as ranked; `hid`: not with two windows. */
type Case = [
  name: string,
  days: string[],
  o: Options,
  card: Date,
  since: Date | null,
  gains: number[],
  hid: boolean,
];
const START = utc("02:00");
const END = utc("15:15");
const CASES: Case[] = [
  ["an End against the Start", [FRIDAY], {}, END, START, [1077, 1077], true],
  ["an End against a daily update in the gap", [IN_GAP], {}, END, at(IN_GAP), [577, 577], true],
  [
    "an End against an older update, with no Start",
    [FRIDAY],
    { skip: ["02:00"] },
    END,
    at(FRIDAY),
    [1082, 1082],
    true,
  ],
  ["an End against nothing", [], { skip: ["02:00"] }, END, null, [], false],
  ["a daily update against the Start", [IN_GAP], {}, at(IN_GAP), START, [500, 500], true],
  [
    "the next daily update, with no End",
    [SUNDAY],
    { upTo: "15:00" },
    at(SUNDAY),
    START,
    [1100, 1100],
    true,
  ],
  ["the Start", [FRIDAY], {}, START, at(FRIDAY), [5, 5], false],
  ["the Start against nothing", [], {}, START, null, [], false],
  ["the first daily update after the End", [SUNDAY], {}, at(SUNDAY), END, [23, 23], false],
  ["two daily updates", [SUNDAY, MONDAY], {}, at(MONDAY), at(SUNDAY), [60, 50], false],
  [
    "two daily updates, one in the gap",
    [IN_GAP, SUNDAY],
    { upTo: "15:00" },
    at(SUNDAY),
    at(IN_GAP),
    [600, 600],
    false,
  ],
];

/** The card read at `when`, as the page's head, the filtered page and the API give it. */
async function cardAt(when: Date) {
  const is = (c: { at: Date }) => c.at.getTime() === when.getTime();
  const [entry, card, body] = [
    (await memberHistoryIndex(db, 1))?.entries.find(is),
    (await memberHistory(db, 1))?.cards.find(is),
    await memberHistoryCard(db, 1, when),
  ];
  if (!entry || !card || !body) throw new Error("no card");
  return { entry, card, body };
}

type Entry = Awaited<ReturnType<typeof cardAt>>["entry"];

/** The closed card's text and the props of its contents. */
async function headOf(entry: Entry) {
  lazy.props = [];
  const props = { unionId: 1, entry, filter: null, clock, copy: en };
  const text = await textIn(createElement(HistoryCardView, props));
  return { text, props: lazy.props[0] };
}

const bodyText = (props: ComponentProps<typeof CardBody>) => textIn(createElement(CardBody, props));

describe("a member history card", () => {
  it.each(CASES)("%s (two windows)", async (_, days, o, when, since, gains, hid) => {
    await seed(days, o);
    const { entry, card, body } = await cardAt(when);
    expect(card.since).toEqual(since);
    expect(card.changed.map((m) => m.killsChange)).toEqual(hid ? [] : gains);
    expect(body.changed).toEqual(card.changed);
    // A card whose changes are not shown is in Kills too: it says why it has none.
    expect(matchesFilter(card, "kills")).toBe(gains.length > 0);

    const flag = hid ? { spansWindows: true } : {};
    const flagOf = (x: object) => ("spansWindows" in x ? { spansWindows: x.spansWindows } : {});
    expect([entry, card, body].map(flagOf)).toEqual([flag, flag, flag]);

    const head = await headOf(entry);
    expect(flagOf(head.props ?? {})).toEqual(flag);
    const text = await bodyText({ body, filter: null, first: since === null, ...flag });
    expect(text.includes(note)).toBe(hid);
    const underKills = await bodyText({ body, filter: "kills", first: since === null, ...flag });
    expect(underKills.includes(note)).toBe(hid);
    expect(head.text.includes(noChange)).toBe(!hid && since !== null);
    expect(text).not.toContain(noChange);
    expect(text.includes(en.history.first)).toBe(since === null);
  });

  it.each(CASES)("%s keeps its changes with one window", async (_, days, o, when, since, gains) => {
    // The same readings, so only the configured windows can make a difference.
    await seed(days, o);
    await db.delete(eventWindows).where(eq(eventWindows.n, 2));
    const { entry, card, body } = await cardAt(when);
    for (const x of [entry, card, body]) expect(x).not.toHaveProperty("spansWindows");
    expect(Object.keys(body)).toEqual(["roster", "joined", "left", "renamed", "changed"]);
    expect(Object.keys(entry)).toEqual(["at", "event", "since", "counts"]);
    expect(card.changed.map((m) => m.killsChange)).toEqual(gains);
    expect(matchesFilter(card, "kills")).toBe(gains.length > 0);
    const head = await headOf(entry);
    expect(head.props).not.toHaveProperty("spansWindows");
    expect(head.text.includes(noChange)).toBe(since !== null);
    const text = await bodyText({ body, filter: null, first: since === null });
    expect(text).not.toContain(note);
  });

  it("with hidden changes keeps who joined and left, and Joined, Left and Kills find it", async () => {
    // Before the windows' gap 12 is in the alliance, after it 13 is.
    await seed([], { rosters: (t) => ({ 1: t < "14:00" ? [11, 12] : [11, 13] }) });
    const { entry, card, body } = await cardAt(END);
    expect(entry.counts).toEqual({ joined: 1, left: 1, renamed: 0 });
    expect(
      (["joined", "left", "renamed", "kills"] as const).filter((f) => matchesFilter(card, f)),
    ).toEqual(["joined", "left", "kills"]);
    const text = await bodyText({ body, filter: "joined", first: false, spansWindows: true });
    expect(text).toContain("13");
    expect(text).toContain(note);
  });

  const later = (time: string) => new Date(utc(time).getTime() + 7 * 86_400_000);
  it.each<[string, Options, Date, number]>([
    ["Start", {}, later("02:00"), 1234],
    ["End", { skip: ["02:00"] }, later("02:45"), 1241],
  ])(
    "of a one-window event's %s keeps its changes since a two-window event's Start",
    async (_, o, when, gain) => {
      // Nothing was read between them, so it counts the first event's gap: an ordinary dated change.
      await seed([], { upTo: "02:15" });
      await seedNextWeek(db, o);
      const { entry, card, body } = await cardAt(when);
      expect(card.since).toEqual(START);
      expect(body.changed.map((m) => m.killsChange)).toEqual([gain, gain]);
      for (const x of [entry, card, body]) expect(x).not.toHaveProperty("spansWindows");
      expect(Object.keys(body)).toEqual(["roster", "joined", "left", "renamed", "changed"]);
      const head = await headOf(entry);
      expect(Object.keys(head.props ?? {})).toEqual(["unionId", "at", "filter", "first"]);
      expect(head.text).toContain(noChange);
      const text = await bodyText({ body, filter: "kills", first: false });
      expect(text).toContain(gain.toLocaleString("en"));
      expect(text).not.toContain(note);
    },
  );

  it("of another two-window event hides its own End's changes, but not its Start's", async () => {
    await seed([], { upTo: "02:15" });
    const eventId = await seedNextWeek(db);
    const [beforeAt, afterAt] = [later("14:15"), later("15:15")];
    await db.insert(eventWindows).values({ eventId, n: 2, beforeAt, afterAt });
    const start = (await cardAt(later("02:00"))).body;
    expect(start.changed.map((m) => m.killsChange)).toEqual([1234, 1234]);
    expect(start).not.toHaveProperty("spansWindows");
    expect((await cardAt(later("02:45"))).body).toMatchObject({ changed: [], spansWindows: true });
  });

  it("has no changes in the API's response, which says so, and has them with one window", async () => {
    await seed([]);
    const card = async () => {
      const url = `/api/alliances/1/history?at=${END.toISOString()}`;
      const res = await GET(request(url), { params: Promise.resolve({ unionId: "1" }) });
      return (await res.json()) as object;
    };
    expect(await card()).toMatchObject({ changed: [], spansWindows: true });
    await db.delete(eventWindows).where(eq(eventWindows.n, 2));
    const one = await card();
    expect(one).toMatchObject({ changed: [{ killsChange: 1077 }, { killsChange: 1077 }] });
    expect(one).not.toHaveProperty("spansWindows");
  });

  it("uses the event's configured windows, not its readings", async () => {
    // Neither reading between the windows was stored.
    await seed([], { skip: ["02:45", "14:15"] });
    expect((await cardAt(END)).body).toMatchObject({ spansWindows: true, changed: [] });
  });

  it("ranks nothing from an old response with changes, nor says that nobody changed", async () => {
    const was = (uid: number) => ({ uid, name: `m${uid}`, power: 9, kills: 2_000_500 });
    const old = {
      roster: [was(11)],
      joined: [],
      left: [],
      renamed: [],
      changed: [{ ...was(11), powerChange: 0, killsChange: 2_000_010 }],
    };
    const props = { body: old, filter: null, first: false };
    const hidden = await bodyText({ ...props, spansWindows: true });
    expect(hidden).toContain(note);
    expect(hidden).not.toContain("m11");
    expect(hidden).not.toContain(noChange);
    expect(await bodyText(props)).toContain("m11");
    // The whole card, from the page's data to its loaded contents.
    await seed([]);
    const whole = async () => {
      lazy.loaded = old;
      const { text } = await headOf((await cardAt(END)).entry).finally(() => {
        lazy.loaded = null;
      });
      return text;
    };
    const flagged = await whole();
    expect(flagged).toContain(note);
    expect(flagged).not.toContain("m11");
    expect(flagged).not.toContain(noChange);
    await db.delete(eventWindows).where(eq(eventWindows.n, 2));
    expect(await whole()).toContain("m11");
    // A late Start can change what a card compares with after its page was made: the response says so too.
    const fresh = { ...old, changed: [], spansWindows: true as const };
    const late = await bodyText({ ...props, body: fresh });
    expect(late).toContain(note);
    expect(late).not.toContain(noChange);
  });
});

describe("the member history page", () => {
  const page = async (show?: string, before?: Date) => {
    const search = { ...(show && { show }), ...(before && { before: before.toISOString() }) };
    lazy.props = [];
    const params = Promise.resolve({ unionId: "1" });
    return textIn(await HistoryPage({ params, searchParams: Promise.resolve(search) }));
  };
  /** Each listed card's time, newest first, and whether its changes are not shown. */
  const listed = () =>
    lazy.props.map((p) => [new Date((p as { at: string }).at), "spansWindows" in p]);

  it("lists a card with hidden changes under Kills, with its own flag and no note on the page", async () => {
    await seed([]);
    const kills = await page("kills");
    expect(listed()).toEqual([[END, true]]);
    expect(kills).toContain(en.status.end);
    expect(kills).not.toContain(en.history.none);
    for (const show of [undefined, "joined", "kills"]) expect(await page(show)).not.toContain(note);
    expect(await page("joined")).toContain(en.history.none);
  });

  it("lists hidden, daily and one-window cards together, and on older pages", async () => {
    await seed([SUNDAY, MONDAY]);
    await seedNextWeek(db);
    const [start, end] = ["02:00", "02:45"].map((t) => new Date(utc(t).getTime() + 7 * 86_400_000));
    const all = [
      [end, false],
      [start, false],
      [at(MONDAY), false],
      [at(SUNDAY), false],
      [END, true],
    ];
    expect(await page("kills")).not.toContain(note);
    expect(listed()).toEqual(all);
    await page();
    expect(listed()).toEqual([...all, [START, false]]);
    await page("kills", at(MONDAY));
    expect(listed()).toEqual(all.slice(3));
    await page("kills", at(SUNDAY));
    expect(listed()).toEqual(all.slice(4));
    // Older than the End, only the first reading is left, and it has nothing to compare with.
    expect(await page("kills", END)).toContain(en.history.none);
    expect(listed()).toEqual([]);
  });

  it("keeps Joined, Left and Renamed as they are", async () => {
    await seed([FRIDAY, SUNDAY], { rosters: (t) => ({ 1: t < "14:00" ? [11, 12] : [11, 13] }) });
    for (const show of ["joined", "left"]) {
      await page(show);
      // The End, where 13 took 12's place, and Sunday's update, where it is the other way round.
      expect(listed()).toEqual([
        [at(SUNDAY), false],
        [END, true],
      ]);
    }
    expect(await page("renamed")).toContain(en.history.none);
  });

  it("does not list a first End under Kills", async () => {
    await seed([], { skip: ["02:00"] });
    expect(await page("kills")).toContain(en.history.none);
    expect(listed()).toEqual([]);
    await page();
    expect(listed()).toEqual([[END, false]]);
  });

  it("is as it was with one window", async () => {
    await seed([FRIDAY, SUNDAY]);
    await db.delete(eventWindows).where(eq(eventWindows.n, 2));
    for (const show of [undefined, "kills"]) {
      expect(await page(show)).not.toContain(note);
      expect(lazy.props).toHaveLength(show ? 3 : 4);
      for (const props of lazy.props)
        expect(Object.keys(props)).toEqual(["unionId", "at", "filter", "first"]);
    }
    expect(await page("joined")).toContain(en.history.none);
  });
});
