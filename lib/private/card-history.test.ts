// The member card's History, per member (issue 516) against a real Postgres (PGlite): the posted thanks that
// named them, one line a week, and their roll call marks, newest first, over the last 8 game weeks. Raid
// prep, a deleted roll call, a cleared mark and the Roll call tab turned off say nothing (D75, D126, D136).
// Invented names only.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { findWorkspaceBySlug, recordSignIn, saveWorkspace } from "../repo/workspaces";
import { rollCallMarks, rollCalls } from "../schema";
import { thanksShares, thanksTakedowns } from "../schema-board";
import { requireWorkspace, type WorkspaceAccess } from "./access";
import { cardHistory } from "./card-history";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { createSession } from "./session";

const ZONE = "Etc/GMT+2";
/** Thursday 3 Dec 2026, 14:00 ST: the window starts on Monday 12 Oct (8 game weeks, this one included). */
const NOW = new Date("2026-12-03T16:00:00Z");
const ME = { uid: 101, name: "Fennick" };
const t = WORKSPACE_DICTIONARIES.en;
const date = (day: string) => `<${day}>`;

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  await saveWorkspace(db, { unionId: 1, slug: "alpha", discordGuildId: "1", leaderRoleIds: ["2"] });
  await saveWorkspace(db, { unionId: 2, slug: "bravo", discordGuildId: "3", leaderRoleIds: ["4"] });
});

async function signedIn(): Promise<WorkspaceAccess> {
  const ws = await findWorkspaceBySlug(db, "alpha");
  const userId = await recordSignIn(db, ws?.id ?? 0, "alpha-ana", "Ana", NOW);
  const { token } = await createSession(db, ws?.id ?? 0, userId, NOW, null, "officer");
  const access = await requireWorkspace(db, "alpha", { get: () => ({ value: token }) }, NOW);
  if (!access.ok) throw new Error("no access");
  return access;
}

const history = (access: WorkspaceAccess) =>
  cardHistory(db, access, ME, { now: NOW, zone: ZONE, t }, date);

let n = 0;
/** One share of `week` to `target`, naming `names`. */
const share = (
  workspaceId: number,
  week: string,
  target: string,
  names: string[],
  status = "posted",
) => ({
  workspaceId,
  requestId: `r${++n}`,
  target,
  week,
  texts: { en: "Thanks" },
  names,
  status,
  sharedAt: NOW,
});

/** A roll call of `kind` on `day` with ME's marks, oldest version first. */
async function call(
  workspaceId: number,
  kind: string,
  day: string,
  marks: (string | null)[],
  more: Partial<typeof rollCalls.$inferInsert> = {},
) {
  const [row] = await db
    .insert(rollCalls)
    .values({ workspaceId, kind, day, week: day, requestId: `c${++n}`, ...more })
    .returning({ id: rollCalls.id });
  for (const [i, mark] of marks.entries())
    await db.insert(rollCallMarks).values({
      rollCallId: row?.id ?? 0,
      uid: ME.uid,
      version: i + 1,
      mark,
      writtenAt: NOW,
    });
}

describe("the member card's History (issue 516)", () => {
  it("names each week whose posted thanks named them once, Discord before the members' board, taken-down ones left out", async () => {
    const alpha = await signedIn();
    const bravo = (await findWorkspaceBySlug(db, "bravo"))?.id ?? 0;
    await db.insert(thanksShares).values([
      share(alpha.workspaceId, "2026-11-23", "board", ["Ana", ME.name]),
      share(alpha.workspaceId, "2026-11-23", "discord", [ME.name]),
      share(alpha.workspaceId, "2026-11-30", "board", [ME.name]),
      // A board share an officer took down (below).
      share(alpha.workspaceId, "2026-11-02", "board", [ME.name]),
      // A share that failed, one that named someone else, one before the window, another workspace's.
      share(alpha.workspaceId, "2026-11-16", "discord", [ME.name], "failed"),
      share(alpha.workspaceId, "2026-11-09", "board", ["Ana"]),
      share(alpha.workspaceId, "2026-10-05", "board", [ME.name]),
      share(bravo, "2026-11-02", "board", [ME.name]),
    ]);
    const [down] = await db
      .select({ id: thanksShares.id })
      .from(thanksShares)
      .where(eq(thanksShares.week, "2026-11-02"));
    await db.insert(thanksTakedowns).values({ shareId: down?.id ?? 0, takenAt: NOW });
    expect((await history(alpha)).thanks).toEqual({
      head: "Thanks shared",
      lines: [
        "Week of <2026-11-30> · members’ board",
        "Week of <2026-11-23> · Discord, members’ board",
      ],
    });
  });

  it("lists their roll call marks newest first, archived kept; Raid prep, deleted, cleared and others' left out", async () => {
    const alpha = await signedIn();
    const bravo = (await findWorkspaceBySlug(db, "bravo"))?.id ?? 0;
    const ws = alpha.workspaceId;
    await call(ws, "raid", "2026-11-14", ["yes"]);
    await call(ws, "cheese", "2026-11-28", ["yes", "no"], { archivedAt: NOW });
    await call(ws, "shield", "2026-11-28", ["yes"]);
    await call(ws, "raid", "2026-11-21", ["yes"], { deletedAt: NOW });
    await call(ws, "raid", "2026-11-07", ["yes", null]);
    // The window's first day is in; the Sunday before it and a roll call after today are out.
    await call(ws, "cheese", "2026-10-12", ["yes"]);
    await call(ws, "raid", "2026-10-11", ["yes"]);
    await call(ws, "raid", "2026-12-05", ["yes"]);
    await call(bravo, "raid", "2026-11-21", ["yes"]);
    expect((await history(alpha)).rollCalls).toEqual({
      head: "Roll calls, last 8 weeks",
      lines: [
        "<2026-11-28> · Cheese Trap: Not this time",
        "<2026-11-14> · Undead Siege: Took part",
        "<2026-10-12> · Cheese Trap: Took part",
      ],
    });
  });

  it("says nothing of roll calls while the Roll call tab is off (D126)", async () => {
    const access = await signedIn();
    await call(access.workspaceId, "raid", "2026-11-14", ["yes"]);
    const off = {
      ...access,
      features: {
        ...access.features,
        on: new Set([...access.features.on].filter((f) => f !== "roll_call")),
      },
    };
    expect((await history(off)).rollCalls).toBeNull();
    expect((await history(access)).rollCalls?.lines).toHaveLength(1);
  });
});
