// The full upstream answers (D170) on PGlite: a failed write carries no part of one, no read selects one, and
// no download has one. Invented values.
import { getTableConfig } from "drizzle-orm/pg-core";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { errorRow } from "../collector-rows";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { appErrorDetail } from "../report-error";
import { playerAnswer } from "../squads.test-helpers";
import { seedEverything, seedRoster, seedWorkspace } from "../workspace-data.test-helpers";
import { insertAllianceRow, insertSampleRow } from "./alliance-snapshots";
import { storeBoardAnswer } from "./alliances";
import { storeDailyRoster } from "./daily-reads";
import { createManualEvent } from "./events";
import { finishSuggestion, opponentReads, type OpponentRead, updateOpponentRead } from "./kvk";
import { storePlayerRead } from "./player-reads";
import {
  currentOpponent,
  opponentsOn,
  pastOpponents,
  readsOf,
  saveRead,
  setOpponent,
} from "./raid-opponents";
import { startSnapshot } from "./snapshots";
import { WORKSPACE_TABLES, workspaceDumps } from "./workspace-data";

const NOW = new Date("2026-11-20T02:00:00Z");
const SATURDAY = "2026-11-21";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

/** The SQL a read sends. */
async function sqlOf(read: (db: Db) => Promise<unknown>): Promise<string> {
  const session = (db as unknown as { session: { prepareQuery: (...a: unknown[]) => unknown } })
    .session;
  const real = session.prepareQuery;
  const sent: string[] = [];
  session.prepareQuery = function (...args: unknown[]) {
    sent.push((args[0] as { sql: string }).sql);
    return real.apply(this, args);
  };
  try {
    await read(db);
  } finally {
    session.prepareQuery = real;
  }
  expect(sent.length).toBeGreaterThan(0);
  return sent.join("\n");
}

describe("the full upstream answers (D170)", () => {
  it("let every failed write carry its class and Postgres code only, never a field of the answer", async () => {
    const event = await createManualEvent(db, "Round", NOW);
    const held = {
      id: (await startSnapshot(db, event.id, "before", NOW, null)) ?? 0,
      startedAt: NOW,
    };
    // jsonb refuses a NUL, so Postgres fails each write on the answer itself.
    const raw = { x: 98765, avatar_url: "https://avatar.example.test", nick: "Wren\0" };
    const row = { ...errorRow(1, "x"), error: null, raw };
    const raid = { workspaceId: 1, saturday: SATURDAY };
    const roster = { memberUids: [], memberNames: [], memberPower: [], memberKills: [] };
    const kvk = { opponentId: 1, phase: "before", tag: "AAA" } as OpponentRead;
    const opponent = { server: 328, unionId: 9, tag: "ZZZ", setAt: NOW };
    const writes: Record<string, () => Promise<unknown>> = {
      sample: () => insertSampleRow(db, 1, row, []),
      phase: () => insertAllianceRow(db, held, row, []),
      daily: () =>
        storeDailyRoster(
          db,
          SATURDAY,
          { unionId: 1, isFresh: true, error: null, ...roster, rawJson: raw },
          NOW,
        ),
      player: () => storePlayerRead(db, 1, playerAnswer(7, [], null, { raw }), NOW),
      kvk: () => updateOpponentRead(db, { ...kvk, rawJson: raw }),
      suggestion: () =>
        finishSuggestion(
          db,
          { eventAt: NOW, server: 326 },
          { alliances: [], pulledAt: NOW, rawJson: raw },
          NOW,
        ),
      raidRead: () => saveRead(db, { ...raid, phase: "start", side: "them" }, { rawJson: raw }),
      raidOpponent: () => setOpponent(db, { ...raid, ...opponent, rawJson: raw }),
      board: () => storeBoardAnswer(db, { server: 325, readAt: NOW, rawJson: raw }),
    };
    for (const [name, write] of Object.entries(writes)) {
      const error = await write().then(
        () => null,
        (e: unknown) => e as Error,
      );
      expect(error?.message, name).toMatch(/^[a-z_]+\.write_failed \w+ 22P05$/);
      expect(error?.cause, name).toBeUndefined();
      const kept = JSON.stringify([appErrorDetail(error, []), error?.stack]);
      for (const marker of ["98765", "avatar", "Wren"]) expect(kept, name).not.toContain(marker);
    }
  });

  it("are never selected by the opponents' reads", async () => {
    const reads: ((on: Db) => Promise<unknown>)[] = [
      (on) => currentOpponent(on, 1, SATURDAY),
      (on) => opponentsOn(on, SATURDAY),
      (on) => pastOpponents(on, 1, SATURDAY, 12),
      (on) => readsOf(on, 1, [SATURDAY]),
      (on) => opponentReads(on, [1]),
    ];
    for (const read of reads) {
      const sent = await sqlOf(read);
      expect(sent).toContain("union_id");
      expect(sent).not.toContain("raw_json");
    }
  });

  it("can be in no download under another name: every jsonb column of a downloaded table is approved here", () => {
    // Add a column only when it holds no upstream answer. player_reads.raw_json is one, and is never downloaded.
    const approved = [
      // Written by officers or members, or read from their screenshots; a fact can be the tracker's one might number.
      "calendar_entries.edits",
      "calendar_occurrences.edits",
      "calendar_occurrences.standby",
      "garrison_plans.enemy_history",
      "garrison_plans.pairs",
      "kvk_plans.roles",
      "kvk_plans.teams",
      "map_plans.items",
      // Who a plan started from last known places did not place, why, and two times (issue 1092).
      "map_plans.start",
      "member_facts.value",
      "member_self_reports.value",
      "screenshot_drafts.pages",
      "screenshot_drafts.rows",
      "start_here.edits",
      "start_here.texts",
      "thanks_shares.names",
      "thanks_shares.texts",
      // Chosen fields of a squad (D117, D132), never the answer.
      "member_squads.heroes",
      "member_squads.troops",
      // The allowlist entry the R5 removed, kept for its Undo (issue 621): a seat, an end and who added it.
      "workspace_users.access_removed_entry",
    ];
    const json = WORKSPACE_TABLES.filter((t) => t.file !== null).flatMap((t) =>
      getTableConfig(t.table)
        .columns.filter((c) => /^jsonb?(\[|$)/.test(c.getSQLType()))
        .map((c) => `${getTableConfig(t.table).name}.${c.name}`),
    );
    expect(json.toSorted()).toEqual([...approved, "player_reads.raw_json"].toSorted());
  });

  it("are in no downloaded table", async () => {
    const nse = await seedWorkspace(db, "nse", 67109944);
    await seedRoster(db, nse.unionId);
    await seedEverything(db, nse);
    const dumps = await workspaceDumps(db, { id: nse.workspaceId, unionId: nse.unionId });
    expect(dumps.map((d) => d.file)).toContain("player-reads");
    expect(dumps.flatMap((d) => d.columns)).not.toContain("raw_json");
  });
});
