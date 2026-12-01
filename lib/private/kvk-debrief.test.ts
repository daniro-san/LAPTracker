// Insights → KvK → Debrief (issue 872): each section from seeded data, no member who gained nothing named,
// no debrief in an Origin of the Curse week, a card with no blocked roster key, and the own alliance only.
// Against a real Postgres (PGlite). Invented names and places only.
import { and, eq, inArray } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { TEST_ENV } from "../app-context.test-helpers";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { findBlockedKeys } from "../queries/blocked-keys";
import { newestEndedEvent } from "../repo/workspace-rosters";
import {
  allianceSnapshots,
  dailyRosters,
  events,
  memberSnapshots,
  rollCallMarks,
  rollCalls,
  snapshots,
  workspaces,
} from "../schema";
import { raidOpponents, raidReads } from "../schema-shield";
import { playerReads } from "../schema-squads";
import type { WorkspaceAccess } from "./access";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { kvkDebriefView } from "./kvk-debrief";
import { debriefCard, foughtLine, renderDebriefCard } from "./kvk-debrief-card";

const OURS = 900_001;
const THEIRS = 900_002;
/** Saturday 2026-11-21 is a KvK (ST is UTC here); Saturday 2026-12-05 is an Origin of the Curse. */
const AT = new Date("2026-11-21T14:00:00Z");
const NOW = new Date("2026-11-23T12:00:00Z");
/** uid → kills at the Start and End, might at the Start and End, place. Invented 2 gained nothing. */
const MEMBERS = {
  [OURS]: [
    { uid: 1, kills: [100, 130], power: [1000, 800], x: 101, y: 101 },
    { uid: 2, kills: [100, 100], power: [1000, 900], x: 140, y: 140 },
    { uid: 3, kills: [100, 110], power: [1000, 700], x: 300, y: 300 },
  ],
  [THEIRS]: [
    { uid: 7, kills: [100, 500], power: [1000, 900], x: 700, y: 700 },
    { uid: 8, kills: [100, 600], power: [1000, 900], x: 710, y: 710 },
  ],
};
const CFG = { ...TEST_ENV, SERVER_TZ: "UTC" };
const nameOf = (uid: number) => (uid > 6 ? `Theirs ${uid}` : `Invented ${uid}`);

describe("kvkDebriefView", () => {
  let db: Db;
  const ids = { ours: 0, theirs: 0 };
  const access = () =>
    ({
      workspaceId: ids.ours,
      unionId: OURS,
      features: { on: new Set(["shield_check"]) },
    }) as unknown as WorkspaceAccess;
  /** The seeded KvK's debrief, which must be there. */
  async function shown() {
    const d = await kvkDebriefView(db, access(), NOW, { cfg: CFG, matchup: false });
    if (!d) throw new Error("no debrief");
    return d;
  }
  beforeAll(async () => {
    db = await openTestDb();
  });
  beforeEach(async () => {
    await truncateAll(db);
    const rows = await db
      .insert(workspaces)
      .values([
        { unionId: OURS, slug: "alpha", discordGuildId: "1", leaderRoleIds: ["2"] },
        { unionId: THEIRS, slug: "bravo", discordGuildId: "3", leaderRoleIds: ["4"] },
      ])
      .returning({ id: workspaces.id });
    ids.ours = rows[0]?.id ?? 0;
    ids.theirs = rows[1]?.id ?? 0;
    await event(AT);
    // The day after: ours back to 2400 of the 2300 → 3000 lost; theirs alike.
    for (const [unionId, list] of Object.entries(MEMBERS)) {
      const members = list.map((m) => ({ uid: m.uid, nick_name: nameOf(m.uid), power: 800 }));
      await db.insert(dailyRosters).values({
        readDay: "2026-11-22",
        unionId: Number(unionId),
        memberCount: members.length,
        isFresh: true,
        sourceUpdatedAt: new Date("2026-11-22T23:30:00Z"),
        memberUids: members.map((m) => m.uid),
        memberNames: members.map((m) => m.nick_name),
        memberPower: members.map((m) => m.power),
        memberKills: members.map(() => 0),
        rawJson: { members },
      });
    }
    // Each workspace's Raid prep of that KvK: Friday's roll call, ✓ and ✗ marks of both parts.
    for (const [workspaceId, marks] of [
      [
        ids.ours,
        [
          [1, "main", "yes"],
          [2, "main", "no"],
          [3, "wall", "yes"],
        ],
      ],
      [
        ids.theirs,
        [
          [2, "wall", "yes"],
          [2, "main", "yes"],
        ],
      ],
    ] as const) {
      const [call] = await db
        .insert(rollCalls)
        .values({ workspaceId, kind: "shield", day: "2026-11-20", week: "2026-11-16" })
        .returning({ id: rollCalls.id });
      await db.insert(rollCallMarks).values(
        marks.map(([uid, part, mark]) => ({
          rollCallId: call?.id ?? 0,
          uid,
          part,
          mark,
          version: 1,
          writtenAt: AT,
        })),
      );
    }
  });

  /** A public scheduled event at `at` with a Start and an End for both alliances. */
  async function event(at: Date) {
    const [row] = await db
      .insert(events)
      .values({
        name: "Saturday Event",
        eventAtUtc: at,
        allianceIds: [OURS, THEIRS],
        beforeAt: new Date(at.getTime() - 2 * 3_600_000),
        afterAt: new Date(at.getTime() + 2 * 3_600_000),
      })
      .returning({ id: events.id });
    for (const [i, phase] of (["before", "after"] as const).entries()) {
      const [snap] = await db
        .insert(snapshots)
        .values({
          eventId: row?.id ?? 0,
          phase,
          startedAt: new Date(at.getTime() + (i * 2 - 1) * 3_600_000),
          status: "complete",
        })
        .returning({ id: snapshots.id });
      for (const [unionId, list] of Object.entries(MEMBERS)) {
        const [alliance] = await db
          .insert(allianceSnapshots)
          .values({
            snapshotId: snap?.id ?? 0,
            unionId: Number(unionId),
            source: "v1",
            isFresh: true,
            // D173 reads only rows with a tracker time: a minute before each reading's run.
            sourceUpdatedAt: new Date(at.getTime() + (i * 2 - 1) * 3_600_000 - 60_000),
            rawJson: {
              members: list.map((m) => ({ uid: m.uid, x: m.x, y: m.y, online: 1 })),
            },
          })
          .returning({ id: allianceSnapshots.id });
        await db.insert(memberSnapshots).values(
          list.map((m) => ({
            allianceSnapshotId: alliance?.id ?? 0,
            uid: m.uid,
            name: nameOf(m.uid),
            kills: m.kills[i],
            power: m.power[i],
          })),
        );
      }
    }
  }

  it("builds Thanks, Roll call and Recovery from the stored KvK; no opponent with none set", async () => {
    const d = await kvkDebriefView(db, access(), NOW, { cfg: CFG, matchup: true });
    if (!d) throw new Error("no debrief");
    expect(d.day).toBe("2026-11-21");
    // Might beside kills (issue 920): each thanked member's End − Start.
    expect(d.thanks).toEqual([
      { uid: 1, name: "Invented 1", gain: 30, switched: false, might: -200, mud: null },
      { uid: 3, name: "Invented 3", gain: 10, switched: false, might: -300, mud: null },
    ]);
    expect([d.counted, d.gainers, d.gained, d.top]).toEqual([3, 2, 40, null]);
    // No sample at the KvK's own time: no split (issue 924), never an estimate.
    expect(d?.when).toEqual({ missing: AT });
    expect(d?.rollCall).toEqual({
      shield: [{ uid: 1, name: "Invented 1" }],
      wall: [{ uid: 3, name: "Invented 3" }],
    });
    expect(d?.recovery).toMatchObject({
      day: "2026-11-21",
      before: 3000,
      after: 2400,
      now: 2400,
      people: [],
      help: [],
    });
    expect(d?.recovery?.days).toHaveLength(1);
    expect(d?.opponent).toBeNull();
  });

  it("never names a member who gained no kills, on the page's data or on the card", async () => {
    const d = await shown();
    expect(d?.thanks.map((p) => p.name)).not.toContain("Invented 2");
    const card = debriefCard(d, { t: WORKSPACE_DICTIONARIES.en, language: "en" });
    expect(JSON.stringify(card)).not.toContain("Invented 2");
    expect(card.sections[0]?.rows).toEqual([
      { label: "Invented 1", value: "+30" },
      { label: "Invented 3", value: "+10" },
    ]);
  });

  it(
    "makes a card with no blocked roster key, no place and only names of members who gained kills",
    { timeout: 40_000 },
    async () => {
      const d = await shown();
      const card = debriefCard(d, { t: WORKSPACE_DICTIONARIES.fr, language: "fr" });
      expect(findBlockedKeys(card)).toEqual([]);
      const text = JSON.stringify(card);
      // Places (101, 140, 300) and the roll call's names stay off the card; its counts are there.
      expect(text).not.toMatch(/\b(?:101|140|300)\b|Invented 2/);
      expect(card.sections[1]?.rows.map((r) => r.value)).toEqual(["1", "1"]);
      const png = await renderDebriefCard(card);
      expect([...png.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    },
  );

  it("gives Fighting in the mud as counts only, never a place, and keeps it off the card (issue 1005)", async () => {
    // Invented history of uid 1 (ours) and uid 7 (Bravo's): in the mud at 14:05 and 14:20, away at 15:00.
    const rows = (uid: number, union: number) =>
      [
        ["14:05", 523, 477],
        ["14:20", 477, 523],
        ["15:00", 777, 333],
      ].map(([t, x, y]) => ({
        uid,
        observed_at: Date.parse(`2026-11-21T${t}:00Z`) / 1000,
        x,
        y,
        union_id: union,
      }));
    await db.insert(playerReads).values([
      { unionId: OURS, uid: 1, readAt: NOW, rawJson: { uid: 1, history: rows(1, OURS) } },
      { unionId: THEIRS, uid: 7, readAt: NOW, rawJson: { uid: 7, history: rows(7, THEIRS) } },
    ]);
    const d = await shown();
    expect(d.thanks.map((p) => p.mud)).toEqual([{ n: 2, notSeen: 0, places: { mud: 2 } }, null]);
    expect(d.mud?.fights).toBe(2);
    expect(d.mud?.readings.map((r) => [r.inMud, r.seen, r.fight])).toEqual([
      [1, 1, true],
      [1, 1, true],
      [0, 0, false],
      [0, 0, false],
      [0, 1, false],
      ...Array<[number, number, boolean]>(11).fill([0, 0, false]),
    ]);
    expect(findBlockedKeys(d)).toEqual([]);
    expect(JSON.stringify(d)).not.toMatch(/\b(?:523|477|777|333)\b/);
    const card = JSON.stringify(debriefCard(d, { t: WORKSPACE_DICTIONARIES.en, language: "en" }));
    expect(card).not.toMatch(/mud|Not seen|stood/i);
  });

  it("draws a thanked member whose name the fonts cannot draw as their uid", async () => {
    const d = await shown();
    const card = debriefCard(
      {
        ...d,
        thanks: [{ uid: 42, name: "龍の会 🔥", gain: 5, switched: false, might: null, mud: null }],
      },
      { t: WORKSPACE_DICTIONARIES.en, language: "en" },
    );
    expect(card.sections[0]?.rows).toEqual([{ label: "#42", value: "+5" }]);
  });

  it("shows the raid opponent's Start to End when no KvK matchup is set (issue 861)", async () => {
    const them = 777_001;
    await db.insert(raidOpponents).values({
      workspaceId: ids.ours,
      saturday: "2026-11-21",
      server: 328,
      unionId: them,
      tag: "RIV",
      setAt: AT,
    });
    const read = (phase: "start" | "end", side: "us" | "them", kills: number, power: number) => ({
      workspaceId: ids.ours,
      saturday: "2026-11-21",
      phase,
      side,
      unionId: side === "us" ? OURS : them,
      memberCount: 1,
      memberUids: [side === "us" ? 1 : 9],
      memberPower: [power],
      memberKills: [kills],
      isFresh: true,
      readAt: AT,
    });
    await db
      .insert(raidReads)
      .values([
        read("start", "us", 100, 1000),
        read("end", "us", 150, 900),
        read("start", "them", 100, 1000),
        read("end", "them", 120, 800),
      ]);
    const d = await shown();
    expect(d.raid).toEqual({
      tag: "RIV",
      server: 328,
      us: { kills: 50, might: -100, members: 1 },
      them: { kills: 20, might: -200, members: 1 },
    });
    const card = debriefCard(d, { t: WORKSPACE_DICTIONARIES.en, language: "en" });
    expect(card.sections[3]).toEqual({
      head: "Opponent",
      lines: ["Raid opponent RIV (S328), Start to End of the raid:"],
      rows: [
        { label: "Kills gained", value: "+50 us · +20 them" },
        { label: "Might change", value: "−100 us · −200 them" },
      ],
    });
  });

  it("has no debrief when the newest KvK-time event is an Origin of the Curse", async () => {
    await event(new Date("2026-12-05T14:00:00Z"));
    expect(
      await kvkDebriefView(db, access(), new Date("2026-12-06T12:00:00Z"), {
        cfg: CFG,
        matchup: true,
      }),
    ).toBeNull();
  });

  it("says where we fought as the owner set it (D174), in each language, and nothing while blank", async () => {
    const lines = async () => {
      const d = await shown();
      return (["en", "pt-BR", "fr"] as const).map((l) =>
        foughtLine(d, { t: WORKSPACE_DICTIONARIES[l] }),
      );
    };
    expect((await shown()).fought).toEqual({ side: null, server: null });
    expect(await lines()).toEqual([null, null, null]);
    await db
      .update(events)
      .set({ side: "attack", foughtOnServer: 324 })
      .where(eq(events.eventAtUtc, AT));
    expect(await lines()).toEqual([
      "Attack on server 324",
      "Ataque no servidor 324",
      "Attaque sur le serveur 324",
    ]);
    await db
      .update(events)
      .set({ side: "defence", foughtOnServer: null })
      .where(eq(events.eventAtUtc, AT));
    expect(await lines()).toEqual(["Defence at home", "Defesa em casa", "Défense à domicile"]);
  });

  it("keeps the KvK of its rules: a newer event that breaks one never takes its place", async () => {
    const newer = new Date(AT.getTime() + 24 * 3_600_000);
    const latest = async () => {
      const rows = await db.select({ id: events.id, at: events.eventAtUtc }).from(events);
      return rows.find((r) => r.at.getTime() === newer.getTime())?.id ?? 0;
    };
    const chosen = () => newestEndedEvent(db, OURS, new Date(AT.getTime() - 3_600_000));
    expect(await chosen()).toEqual(AT);
    await event(newer);
    expect(await chosen()).toEqual(newer);
    const id = await latest();
    for (const broken of [{ manual: true }, { isTest: true }, { visibility: "admin" as const }]) {
      await db.update(events).set(broken).where(eq(events.id, id));
      expect(await chosen(), JSON.stringify(broken)).toEqual(AT);
      await db
        .update(events)
        .set({ manual: false, isTest: false, visibility: "history" })
        .where(eq(events.id, id));
    }
    const ends = db
      .select({ id: snapshots.id })
      .from(snapshots)
      .where(and(eq(snapshots.eventId, id), eq(snapshots.phase, "after")));
    for (const broken of [{ isFresh: false }, { error: "upstream 500" }]) {
      const end = inArray(allianceSnapshots.snapshotId, ends);
      await db.update(allianceSnapshots).set(broken).where(end);
      expect(await chosen(), JSON.stringify(broken)).toEqual(AT);
      await db.update(allianceSnapshots).set({ isFresh: true, error: null }).where(end);
    }
    expect(await chosen()).toEqual(newer);
    // Its End is one between windows (D160), then it has none; and nothing is older than `since`.
    await db.update(snapshots).set({ betweenWindows: true }).where(inArray(snapshots.id, ends));
    expect(await chosen()).toEqual(AT);
    expect(await newestEndedEvent(db, OURS, new Date(AT.getTime() + 1))).toBeNull();
  });

  it("gives the Last KvKs strip and the Thanks card one total for the same KvK (D173, data trust)", async () => {
    // No reading lists Invented 2's kills: unknown, so not a member counted (the old recap rule counted them).
    await db.update(memberSnapshots).set({ kills: null }).where(eq(memberSnapshots.uid, 2));
    const d = await shown();
    const strip = d.last.find((k) => k.eventId === d.eventId);
    const thanks = { kills: d.gained, gainers: d.gainers, members: d.counted };
    expect(thanks).toEqual({ kills: 40, gainers: 2, members: 2 });
    expect(strip).toMatchObject(thanks);
  });

  it("shows no kills gained on Thanks, the card or the strip while D173's gains are paused", async () => {
    const d = await kvkDebriefView(db, access(), NOW, { cfg: CFG, matchup: false, paused: true });
    if (!d) throw new Error("no debrief");
    expect(d).toMatchObject({ thanks: [], counted: null, gainers: null, gained: null, top: null });
    expect(d.last[0]?.kills).toBeNull();
    const card = debriefCard(d, { t: WORKSPACE_DICTIONARIES.en, language: "en" });
    expect(card.sections[0]?.lines[0]).toBe("No kills gained are known for this KvK.");
  });

  it("keeps the total unknown, never 0, when the End lists no member's kills", async () => {
    await db.update(memberSnapshots).set({ kills: null });
    const d = await shown();
    expect([d.gained, d.thanks]).toEqual([null, []]);
  });

  it("reads only the own alliance: its members and its Raid prep marks", async () => {
    const d = await kvkDebriefView(db, access(), NOW, { cfg: CFG, matchup: true });
    expect(JSON.stringify(d)).not.toContain("Theirs");
    // Bravo's ✓ marks for uid 2 are not ours; ours has a ✗ for it and no wall mark.
    expect(d?.rollCall?.wall.map((m) => m.name)).toEqual(["Invented 3"]);
    expect(d?.rollCall?.shield.map((m) => m.name)).toEqual(["Invented 1"]);
  });
});
