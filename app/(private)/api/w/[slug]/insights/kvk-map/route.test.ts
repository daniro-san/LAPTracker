// /api/w/[slug]/insights/kvk-map (D163 amendment 2026-11-28f): the Insights switch, the POST's same-origin
// and input checks, its limits, the answers' no-store header, what each part holds, and that an open map,
// its picker and its timeline always come from the same reading and data, and that a member's history places
// reach the timeline only (issue 972), never logs, Discord, the card or the export. The sessions are in
// member-session.test.ts (D105). Invented names and places only.
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CardModel } from "@/app/(private)/_ui/kvk-map-card-data";
import { checked, type AskPart } from "@/app/(private)/_ui/kvk-map-live";
import { everyone, findOf } from "@/app/(private)/_ui/kvk-map-view";
import type { AppContext } from "@/lib/app-context";
import { testContext } from "@/lib/app-context.test-helpers";
import { T0 } from "@/lib/collector.test-helpers";
import {
  at,
  db,
  ids,
  OURS,
  sample,
  slot,
  started,
  useKvkDb,
} from "@/lib/private/kvk-map.test-helpers";
import { createSession, SESSION_COOKIE } from "@/lib/private/session";
import { allianceSnapshots, authAttempts, snapshots, workspaceUsers } from "@/lib/schema";
import { workspaceFeatures } from "@/lib/schema-features";
import { playerReads } from "@/lib/schema-squads";
import { unzip } from "@/lib/zip.test-helpers";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));

const route = await import("./route");
const dataExport = await import("@/app/(private)/api/w/[slug]/data-export/route");

const ORIGIN = "https://laptracker.test";
const params = { params: Promise.resolve({ slug: "alpha" }) };
let cookie = "";
let event = 0;
let userId = 0;
let version = "";

useKvkDb();
beforeEach(async () => {
  holder.ctx = testContext(db).ctx;
  const [user] = await db
    .insert(workspaceUsers)
    .values({ workspaceId: ids.ours, discordUserId: "u-1", displayName: "Ana" })
    .returning({ id: workspaceUsers.id });
  userId = user?.id ?? 0;
  const session = await createSession(db, ids.ours, userId, T0, null, "officer");
  cookie = `${SESSION_COOKIE}=${session.token}`;
  event = await started();
  await sample(event, "10:15", [[OURS, [1, 2]]]);
  version = await versionNow();
});

const versionNow = async () =>
  ((await (await get(`part=list&mapEvent=${event}`)).json()) as CardModel["list"]).version;
const post = (body: unknown, headers: Record<string, string> = {}) =>
  route.POST(
    new Request(`${ORIGIN}/api/w/alpha/insights/kvk-map`, {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "application/json", cookie, ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    params,
  );
const get = (query: string) =>
  route.GET(
    new Request(`${ORIGIN}/api/w/alpha/insights/kvk-map?${query}`, { headers: { cookie } }),
    params,
  );
const said = async (res: Response) => [res.status, await res.json()];

describe("/api/w/[slug]/insights/kvk-map", () => {
  it("gives one member's timeline, the list and the card, each never stored", async () => {
    const answers = [
      await post({ event, uid: 1, version }),
      await get(`part=list&mapEvent=${event}`),
      await get(`part=card&mapEvent=${event}`),
    ];
    for (const res of answers) {
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
    }
    const [timeline, list, card] = await Promise.all(answers.map((res) => res.text()));
    expect(timeline).toContain("X 401, Y 601");
    expect(timeline).not.toContain("402");
    expect(list).not.toMatch(/Invented|50[12]/);
    expect(card).toContain("Invented 2");
  });

  it("puts a member's history places, server and time in the timeline only: never in logs, Discord, the card, the list or the export", async () => {
    const { ctx, posts } = testContext(db);
    holder.ctx = ctx;
    await db.insert(playerReads).values({
      unionId: OURS,
      uid: 1,
      readAt: at("21:30"),
      rawJson: {
        uid: 1,
        history: [
          {
            observed_at: at("12:05").getTime() / 1000,
            union_id: OURS,
            x: 613,
            y: 619,
            sid: 331,
          },
        ],
      },
    });
    const said: unknown[] = [];
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation((...args) => void said.push(args)),
    );
    try {
      const timeline = await (await post({ event, uid: 1, version })).text();
      // Positive control: the timeline has the place, its server and the tracker's time.
      expect(timeline).toContain("X 613, Y 619");
      expect(timeline).toContain("Server 331");
      expect(timeline).toContain("seen by the tracker at");
      const card = await (await get(`part=card&mapEvent=${event}`)).text();
      const list = await (await get(`part=list&mapEvent=${event}`)).text();
      const zip = await dataExport.POST(
        new Request(`${ORIGIN}/api/w/alpha/data-export`, {
          method: "POST",
          headers: { origin: ORIGIN, "content-type": "application/json", cookie },
          body: JSON.stringify({ requestId: crypto.randomUUID() }),
        }),
        params,
      );
      expect(zip.status).toBe(200);
      const files = [...unzip(new Uint8Array(await zip.arrayBuffer())).values()].join("\n");
      for (const text of [card, list, files, JSON.stringify(said), JSON.stringify(posts)])
        // Whole numbers only: a timestamp, id or request UUID may hold these digits by chance.
        expect(text).not.toMatch(/\b613\b|\b619\b|\b331\b/);
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
  });

  it("is off when Insights is off", async () => {
    await db
      .insert(workspaceFeatures)
      .values({ workspaceId: ids.ours, switches: { insights: false }, updatedAt: T0 });
    for (const res of [
      await post({ event, uid: 1, version }),
      await get("part=list"),
      await get("part=card"),
    ])
      expect(await said(res)).toEqual([403, { code: "turned_off" }]);
  });

  it("refuses a timeline asked from another origin, or not as JSON", async () => {
    for (const headers of [{ origin: "https://other.test" }, { "content-type": "text/plain" }])
      expect(await said(await post({ event, uid: 1, version }, headers))).toEqual([
        403,
        { code: "forbidden" },
      ]);
  });

  it("refuses malformed input, and says nothing is there for another KvK or member", async () => {
    const bad = [
      "{",
      {},
      { event },
      { event, uid: 1 },
      { event: "1", uid: 1, version },
      { event, uid: -1, version },
      { event, uid: 1.5, version },
      { event, uid: 1, version: "x".repeat(101) },
    ];
    for (const body of [...bad, { event, uid: 1, version, more: 1 }])
      expect(await said(await post(body))).toEqual([400, { code: "bad_request" }]);
    for (const query of ["", "part=all", "part="])
      expect(await said(await get(query))).toEqual([400, { code: "bad_request" }]);
    const none = [
      await post({ event: event + 1, uid: 1, version }),
      await post({ event, uid: 99, version }),
      await get("part=list&mapEvent=x"),
      await get(`part=card&mapEvent=${event + 1}`),
    ];
    for (const res of none) expect(await said(res)).toEqual([404, { code: "not_found" }]);
  });

  it("limits a workspace's timelines", async () => {
    await post({ event, uid: 1, version });
    const workspace = eq(authAttempts.key, `kvk-timeline:ws:${ids.ours}`);
    await db.update(authAttempts).set({ count: 600 }).where(workspace);
    expect(await said(await post({ event, uid: 1, version }))).toEqual([
      429,
      { code: "rate_limited" },
    ]);
  });

  it("limits one officer's timelines, failed ones too, without using up the workspace's", async () => {
    await post({ event, uid: 99, version });
    const counts = async () =>
      Object.fromEntries(
        (await db.select().from(authAttempts)).map(({ key, count }) => [key, count]),
      );
    const [own, workspace] = [`kvk-timeline:user:${userId}`, `kvk-timeline:ws:${ids.ours}`];
    expect(await counts()).toEqual({ [own]: 1, [workspace]: 1 });
    await db.update(authAttempts).set({ count: 200 }).where(eq(authAttempts.key, own));
    for (let n = 0; n < 2; n++)
      expect(await said(await post({ event, uid: 99, version }))).toEqual([
        429,
        { code: "rate_limited" },
      ]);
    expect(await counts()).toEqual({ [own]: 202, [workspace]: 1 });
  });
});

describe("a map open on an older reading", () => {
  const at1015 = eq(snapshots.slotAt, at("10:15"));
  const ask = (async (part: string) => {
    const reading = encodeURIComponent(slot("10:15"));
    const res = await get(`part=${part}&mapEvent=${event}&reading=${reading}`);
    return res.status === 404 ? "gone" : await res.json();
  }) as AskPart;
  let open: CardModel;
  beforeEach(async () => {
    await sample(event, "10:30", [[OURS, [1, 2]]]);
    open = (await ask("card")) as CardModel;
  });

  /** What a re-run does: the row goes and a new one is stored, varied by `o`. */
  async function rerun(o: Partial<typeof allianceSnapshots.$inferInsert>) {
    const [old] = await db
      .select({ row: allianceSnapshots })
      .from(allianceSnapshots)
      .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
      .where(at1015);
    if (!old) throw new Error("no row");
    const { id, ...row } = old.row;
    await db.delete(allianceSnapshots).where(eq(allianceSnapshots.id, id));
    await db.insert(allianceSnapshots).values({ ...row, ...o });
  }
  /** The picker's reading and the time over the map (ST, UTC-2 here), and the first house's X. */
  const shown = (model: CardModel) => [
    model.list.readings.options[model.list.readings.chosen]?.label,
    /, (\d\d:\d\d) ST/.exec(model.above.join(" "))?.[1],
    model.scene.dots[0]?.x,
  ];

  /** A later reading: every gain is 30 or more (10 and 20 before it), and only it has member 3. */
  const later = (time: string, kills = [130, 140, 500]) =>
    sample(event, time, [[OURS, [1, 2, 3]]], { memberKills: kills });
  const bandOf2 = (model: CardModel) => model.scene.dots.find((d) => d.uid === 2)?.band;
  const found = (model: CardModel) =>
    findOf(everyone(model.scene), "invented 3").map((i) => everyone(model.scene)[i]);

  it("keeps its reading, and takes the new median, member and list, when a later one is stored", async () => {
    expect(shown(open)).toEqual(["08:15", "08:15", 501]);
    expect([bandOf2(open), found(open)]).toEqual(["more", []]);
    await later("10:45");
    const next = (await checked(open, ask)) as CardModel;
    expect(shown(next)).toEqual(["08:15", "08:15", 501]);
    expect(next.scene.reading).toBe(open.scene.reading);
    expect(next.list.readings.options).toHaveLength(4);
    expect(bandOf2(next)).toBe("fewer");
    expect(next.words.bands.more).toBe("More than 30 kills gained");
    expect(next.legend.map((row) => row.label)).toContain("1 to 30 kills gained");
    // Find, the readout and the list under the map have the new member, with why there is no place.
    expect(found(next)).toMatchObject([{ uid: 3, why: "not in this reading" }]);
    expect(next.items.map((item) => item.id)).toEqual([1, 2, 3]);
    expect(next.absent).toMatchObject([{ title: "Not in this reading (1)" }]);
  });

  it("is the same as on a desk that opens the reading now, after one new reading and after the next", async () => {
    let model = open;
    for (const [time, kills] of [
      ["10:45", [130, 140, 500]],
      ["11:00", [110, 115, 510]],
    ] as const) {
      await later(time, [...kills]);
      model = (await checked(model, ask)) as CardModel;
      expect(model).toEqual(await ask("card"));
      expect(bandOf2(model)).toBe(time === "10:45" ? "fewer" : "more");
    }
    expect(model.list.readings.options).toHaveLength(5);
  });

  it("comes from one read when another reading is stored between the list and the map", async () => {
    await later("10:45");
    const between = (async (part: "card") => {
      if (part === "card") await later("11:00");
      return ask(part);
    }) as AskPart;
    const model = (await checked(open, between)) as CardModel;
    expect(model.list.readings.options).toHaveLength(5);
    expect(model).toEqual(await ask("card"));
    expect((await post({ event, uid: 3, version: model.list.version })).status).toBe(200);
  });

  it("never has the new list or timeline beside the old map, also when the map does not load", async () => {
    await later("10:45");
    const noCard = ((part: "list") => (part === "list" ? ask(part) : null)) as AskPart;
    expect(await checked(open, noCard)).toBeNull();
    const asked = { event, uid: 2, version: open.list.version };
    expect(await said(await post(asked))).toEqual([409, { code: "changed" }]);
    const next = (await checked(open, ask)) as CardModel;
    expect(next.list.version).not.toBe(open.list.version);
    const { rows } = (await (await post({ ...asked, version: next.list.version })).json()) as {
      rows: string[][];
    };
    expect(rows.map(([reading]) => reading)).toEqual(
      next.list.readings.options.map((option) => option.label),
    );
  });

  it("shows the new time and places together when its reading is stored again", async () => {
    await rerun({ sourceUpdatedAt: at("10:12"), memberX: [601, 602] });
    expect(shown((await checked(open, ask)) as CardModel)).toEqual(["08:12", "08:12", 601]);
  });

  it("shows the new places when its reading is stored again with the same time", async () => {
    await rerun({ memberX: [601, 602] });
    expect(shown((await checked(open, ask)) as CardModel)).toEqual(["08:15", "08:15", 601]);
  });

  it("says when its reading is gone and shows nobody's places, then shows it again once back", async () => {
    await db.update(snapshots).set({ status: "running" }).where(at1015);
    for (const gone of [await checked(open, ask), await ask("card")]) {
      expect(gone).toMatchObject({
        kind: "missing",
        labels: { missing: "This reading is not available, so no map is shown." },
        list: { found: false, readings: { chosen: -1, options: [{}, {}] } },
      });
      expect(JSON.stringify(gone)).not.toMatch(/Invented|50[12]|70[12]/);
    }
    const gone = await checked(open, ask);
    await db.update(snapshots).set({ status: "complete" }).where(at1015);
    expect(gone && (await checked(gone, ask))).toEqual(open);
  });

  it("shows nobody's places once no reading is left", async () => {
    await db.update(snapshots).set({ status: "running" });
    const gone = await checked(open, ask);
    expect(gone?.kind).toBe("missing");
    expect(JSON.stringify(gone)).not.toMatch(/Invented|50[12]|70[12]/);
  });

  it("gives no timeline from other data than the map's, also with the same time", async () => {
    const asked = { event, uid: 1, version: open.list.version };
    expect((await post(asked)).status).toBe(200);
    await rerun({ memberX: [601, 602] });
    expect(await said(await post(asked))).toEqual([409, { code: "changed" }]);
    const next = (await checked(open, ask)) as CardModel;
    const rows = await (await post({ ...asked, version: next.list.version })).text();
    expect(rows).toContain("X 601");
  });
});
