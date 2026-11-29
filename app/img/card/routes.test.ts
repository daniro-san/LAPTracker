// The link preview cards (issue 830, D164): an event read by the tick on PGlite, then each /img/card route
// drawn from the pages' shared reads (the in-memory cache of lib/app-context.test-helpers.ts).
import { beforeAll, describe, expect, it, vi } from "vitest";

import { cardText } from "@/app/_ui/link-card-facts";
import type { AppContext } from "@/lib/app-context";
import { request, testContext } from "@/lib/app-context.test-helpers";
import { ago, fakeV1, IDS, minutes, roster } from "@/lib/collector.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb } from "@/lib/db.test-helpers";
import type { LinkCard } from "@/lib/link-card";
import { findBlockedKeys } from "@/lib/queries/blocked-keys";
import { serverDay } from "@/lib/schedule";
import { dailyRosters, events } from "@/lib/schema";
import { allianceBoard, allianceLookups } from "@/lib/schema-alliances";
import { runTick } from "@/lib/tick";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null, cards: [] as LinkCard[] }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
// The alliance pages read the environment directly: the test context's.
vi.mock("@/lib/env", async (original) => ({
  ...(await original<typeof import("@/lib/env")>()),
  getEnv: () => holder.ctx?.env,
}));
// The Discord message's picture (D58) and the page connection's `after` are not what these tests are about.
vi.mock("@/lib/event-image", () => ({ eventImage: async () => new Uint8Array([1]) }));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => undefined,
}));
// The player page's metadata runs on an English request: only Next's request APIs are replaced.
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ "accept-language": "en" }),
}));
vi.mock("@/lib/flags", async (original) => ({
  ...(await original<typeof import("@/lib/flags")>()),
  isOn: async () => true,
}));
// Each card's source data, as handed to the renderer.
vi.mock("@/lib/link-card", async (original) => {
  const real = await original<typeof import("@/lib/link-card")>();
  return {
    ...real,
    linkCardResponse: (card: LinkCard) => {
      holder.cards.push(card);
      return real.linkCardResponse(card);
    },
  };
});

const routes = {
  event: (await import("./event/[id]/route")).GET,
  alliance: (await import("./event/[id]/alliance/[unionId]/route")).GET,
  player: (await import("./player/[uid]/route")).GET,
  board: (await import("./alliance/[unionId]/route")).GET,
  history: (await import("./alliance/[unionId]/history/route")).GET,
};
const { generateMetadata: playerMetadata } = await import("@/app/(pages)/players/[uid]/page");
const pages = {
  alliance: (await import("@/app/(pages)/alliances/[unionId]/page")).generateMetadata,
  history: (await import("@/app/(pages)/alliances/[unionId]/history/page")).generateMetadata,
  inEvent: (await import("@/app/(pages)/events/[id]/alliances/[unionId]/page")).generateMetadata,
};
vi.setConfig({ testTimeout: 30_000 });

const ONLINE_AT = 1_764_000_000;
const UNION = IDS[0] as number;
let eventId = 0;
let db: Db;

beforeAll(async () => {
  db = await openTestDb();
  const t = testContext(db);
  holder.ctx = t.ctx;
  // The Start at 12:00 UTC with 6M might, the End at 16:00 UTC with 9M; the members' raw rows carry the
  // keys no card may show.
  const raw = (id: number) => ({
    union_id: id,
    members: [{ uid: id * 10 + 1, online: 1, last_online_at: ONLINE_AT, x: 1, y: 2 }],
  });
  for (const [at, extra] of [
    [new Date("2026-11-07T12:00:20Z"), {}],
    [new Date("2026-11-07T16:00:20Z"), { totalPower: 9_000_000 }],
  ] as const) {
    t.clock.now = at;
    t.ctx.v1 = fakeV1((id) => roster(id, ago(at, minutes(1)), { ...extra, raw: raw(id) }));
    await runTick(t.ctx, db, "https://laptracker.test");
  }
  const [event] = await db.select({ id: events.id }).from(events);
  eventId = (event as { id: number }).id;
  await db.insert(allianceBoard).values({
    day: "2026-11-07",
    unionId: UNION,
    tag: "T1",
    name: "Alliance board name",
    power: 9_000_000,
    powerRank: 4,
    kills: 500,
    killsRank: 7,
    pulledAt: new Date("2026-11-07T08:00:00Z"),
  });
});

/** The route's response, checked to be a 1200 × 630 PNG, and the card it drew. */
async function drawn(response: Promise<Response>) {
  const res = await response;
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("image/png");
  expect(res.headers.get("cache-control")).toBe(
    "public, max-age=300, s-maxage=300, stale-while-revalidate=3600",
  );
  const png = new DataView(await res.arrayBuffer());
  // IHDR: width and height are the big-endian words at bytes 16 and 20.
  expect([png.getUint32(16), png.getUint32(20)]).toEqual([1200, 630]);
  return holder.cards.at(-1) as LinkCard;
}

const req = (path: string) => request(path, { method: "GET" });
const with_ = <T>(params: T) => ({ params: Promise.resolve(params) });

describe("GET /img/card/*", () => {
  it("draws each page's card as a 1200 × 630 PNG with the facts that page shows", async () => {
    const id = String(eventId);
    const unionId = String(UNION);
    const event = await drawn(routes.event(req(`/img/card/event/${id}`), with_({ id })));
    expect(event.title).toBe("Sat, Nov 7");
    expect(event.rows).toHaveLength(5);
    expect(event.rows?.[0]).toMatchObject({ rank: "#1", value: "9.00M", note: { text: "+3.00M" } });

    const alliance = await drawn(
      routes.alliance(req(`/img/card/event/${id}/alliance/${unionId}`), with_({ id, unionId })),
    );
    expect(alliance.title).toBe(`[T1] Alliance ${UNION}`);
    expect(alliance.figures.map((f) => [f.label, f.value, f.note?.text])).toEqual([
      ["Might", "9.00M", "+3.00M"],
      ["Kills", "300", "0"],
      ["Members", "3", "0"],
      ["Rank", expect.stringMatching(/^#\d+$/), undefined],
    ]);

    const uid = String(UNION * 10 + 3);
    const player = await drawn(routes.player(req(`/img/card/player/${uid}`), with_({ uid })));
    expect(player).toMatchObject({ title: "m3", subtitle: `[T1] Alliance ${UNION}` });
    expect(player.figures.map((f) => f.value)).toEqual(["3.00M", "—", "33"]);

    const history = await drawn(
      routes.history(req(`/img/card/alliance/${unionId}/history`), with_({ unionId })),
    );
    expect(history.figures.map((f) => [f.label, f.value, f.note?.text])).toEqual([
      ["Might", "9.00M", "#4"],
      ["Kills", "500", "#7"],
    ]);
  });

  it("never puts a blocked roster key or its value in a card", async () => {
    holder.cards = [];
    const id = String(eventId);
    const unionId = String(UNION);
    const uid = String(UNION * 10 + 1);
    await Promise.all([
      routes.event(req(`/img/card/event/${id}`), with_({ id })),
      routes.alliance(req(`/img/card/event/${id}/alliance/${unionId}`), with_({ id, unionId })),
      routes.player(req(`/img/card/player/${uid}`), with_({ uid })),
      routes.board(req(`/img/card/alliance/${unionId}`), with_({ unionId })),
      routes.history(req(`/img/card/alliance/${unionId}/history`), with_({ unionId })),
    ]);
    expect(holder.cards).toHaveLength(5);
    expect(findBlockedKeys(holder.cards)).toEqual([]);
    expect(JSON.stringify(holder.cards)).not.toContain(String(ONLINE_AT));
  });

  it("answers a malformed id, an unknown player or event, and an alliance not in the event with a bodyless 404", async () => {
    holder.cards = [];
    const id = String(eventId);
    for (const res of await Promise.all([
      routes.player(req("/img/card/player/abc"), with_({ uid: "abc" })),
      routes.player(req("/img/card/player/999"), with_({ uid: "999" })),
      routes.event(req("/img/card/event/99999"), with_({ id: "99999" })),
      routes.alliance(req(`/img/card/event/${id}/alliance/1`), with_({ id, unionId: "1" })),
      routes.board(req("/img/card/alliance/1"), with_({ unionId: "1" })),
      routes.history(req("/img/card/alliance/1/history"), with_({ unionId: "1" })),
    ])) {
      expect(res.status).toBe(404);
      expect(await res.text()).toBe("");
    }
    expect(holder.cards).toEqual([]);
  });

  it("sends a URL with a query string to the URL without it (308), before drawing anything", async () => {
    holder.cards = [];
    const uid = String(UNION * 10 + 3);
    for (const query of ["?v=123", "?"]) {
      const res = await routes.player(req(`/img/card/player/${uid}${query}`), with_({ uid }));
      expect(res.status).toBe(308);
      expect(res.headers.get("location")).toBe(`https://laptracker.test/img/card/player/${uid}`);
    }
    expect(holder.cards).toEqual([]);
  });
});

describe("player page metadata", () => {
  it("points og:image at the player's card and asks for the large-picture Twitter card", async () => {
    const uid = String(UNION * 10 + 3);
    const meta = await playerMetadata({ params: Promise.resolve({ uid }) });
    expect(meta.openGraph).toMatchObject({
      images: [{ url: `/img/card/player/${uid}`, width: 1200, height: 630 }],
      description: "Might 3.00M · Kills — · Level 33",
    });
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
  });
});

describe("each page's card shows that page's head (#1010)", () => {
  const unionId = String(UNION);
  const noSearch = Promise.resolve({});
  const lines = (card: LinkCard) => card.figures.map((f) => [f.label, f.value, f.note?.text]);
  /** A daily read of the alliance with neutral member rows: its might differs from the board's 9.00M. */
  const dailyRead = (day: string, at: string, power: number) =>
    db.insert(dailyRosters).values({
      readDay: day,
      sourceUpdatedAt: new Date(at),
      unionId: UNION,
      tag: "T1",
      name: "Daily name",
      memberCount: 2,
      totalPower: power,
      totalKills: 0,
      isFresh: true,
      memberUids: [1, 2],
      memberNames: ["d1", "d2"],
      memberPower: [power / 2, power / 2],
      memberKills: [0, 0],
      rawJson: {
        sid: 325,
        capacity: 50,
        members: [
          { uid: 1, nick_name: "d1", power: power / 2, rank_code: 105 },
          { uid: 2, nick_name: "d2", power: power / 2, rank_code: 101 },
        ],
      },
    });

  it.each([
    ["before the Start", "2026-11-06", "2026-11-06T23:31:00Z", 7_100_000, "7.10M"],
    ["between the Start and the End", "2026-11-07", "2026-11-07T14:00:00Z", 7_200_000, "7.20M"],
    ["after the End", "2026-11-08", "2026-11-08T23:31:00Z", 7_300_000, "7.30M"],
  ])("with the daily read %s", async (_, day, at, power, might) => {
    await dailyRead(day, at, power);
    holder.ctx?.publicCache.invalidate();
    // The alliance page: its head's Might (the newest daily read's), Members and Server rank, on the
    // picture and in og:description alike.
    const page = await pages.alliance({ params: Promise.resolve({ unionId }) });
    const card = await drawn(
      routes.board(req(`/img/card/alliance/${unionId}`), with_({ unionId })),
    );
    expect(lines(card)).toEqual([
      ["Might", might, undefined],
      ["Members", "2/50", undefined],
      ["Server rank", "#4", undefined],
    ]);
    expect(page.openGraph).toMatchObject({
      images: [{ url: `/img/card/alliance/${unionId}` }],
      description: cardText(card),
    });
    // The history page: its head is the ranks board line.
    const history = await pages.history({
      params: Promise.resolve({ unionId }),
      searchParams: noSearch,
    });
    const board = await drawn(
      routes.history(req(`/img/card/alliance/${unionId}/history`), with_({ unionId })),
    );
    expect(history.openGraph).toMatchObject({
      images: [{ url: `/img/card/alliance/${unionId}/history` }],
      description: "Might 9.00M #4 · Kills 500 #7",
    });
    expect(cardText(board)).toBe("Might 9.00M #4 · Kills 500 #7");
    // The alliance in the event: its summary band's figures, one card for the text and the picture.
    const id = String(eventId);
    const inEvent = await pages.inEvent({
      params: Promise.resolve({ id, unionId }),
      searchParams: noSearch,
    });
    const event = await drawn(
      routes.alliance(req(`/img/card/event/${id}/alliance/${unionId}`), with_({ id, unionId })),
    );
    expect(inEvent.openGraph).toMatchObject({ description: cardText(event) });
    expect(cardText(event)).toMatch(
      /^Might 9\.00M \+3\.00M · Kills 300 0 · Members 3 0 · Rank #\d+$/,
    );
  });

  it("after a lookup, the alliance picture shows the lookup's read, as the head and the text do", async () => {
    // The picture's entry is kept from before the lookup; the lookup stores a read and clears no cache.
    holder.ctx?.publicCache.invalidate();
    const plain = `/img/card/alliance/${unionId}`;
    expect(lines(await drawn(routes.board(req(plain), with_({ unionId }))))[0]).toEqual([
      "Might",
      "7.30M",
      undefined,
    ]);
    const now = new Date();
    const today = serverDay(now, (holder.ctx as AppContext).env);
    await dailyRead(today, now.toISOString(), 7_400_000);
    await db.insert(allianceLookups).values({
      unionId: UNION,
      day: today,
      claimedAt: new Date(now.getTime() - 5_000),
      finishedAt: now,
      status: "done",
    });
    const page = await pages.alliance({ params: Promise.resolve({ unionId }) });
    const url = `${plain}?l=${now.getTime()}`;
    const card = await drawn(routes.board(req(url), with_({ unionId })));
    expect(lines(card)[0]).toEqual(["Might", "7.40M", undefined]);
    expect(page.openGraph).toMatchObject({ images: [{ url }], description: cardText(card) });
    // The URL without the lookup, or with a made-up one, is sent to the page's own, before anything is drawn.
    for (const asked of [plain, `${plain}?l=123`, `${plain}?l=x`]) {
      const res = await routes.board(req(asked), with_({ unionId }));
      expect([res.status, res.headers.get("location")]).toEqual([
        308,
        `https://laptracker.test${url}`,
      ]);
    }
  });
});
