// The tick's daily jobs after the day's first read (lib/tick.ts): D115's app_errors past 30 days are
// deleted, D132's player reads keep their columns but lose raw bodies past 90 days, D157's feedback past
// 180 days is deleted, and so are posted Discord answers' claims past 2 days (issue 922). A failed job is a
// "Needs you" row on /admin until a later night's job succeeds (issue 507).
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { needsYou } from "@/app/_ui/admin/needs-you";
import { makeClock } from "@/app/_ui/format";
import { OWN_ALLIANCE_ID } from "@/config/alliances";
import type { AppContext } from "@/lib/app-context";
import { request, TEST_CRON_SECRET, testContext } from "@/lib/app-context.test-helpers";
import { ago, fakeV1, minutes, roster } from "@/lib/collector.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { failedCleanups } from "@/lib/queries/admin-page";
import { purgeOldFeedback } from "@/lib/repo/feedback";
import { clearOldPlayerRaw } from "@/lib/repo/player-reads";
import { saveWorkspace } from "@/lib/repo/workspaces";
import { appErrors, workspaces } from "@/lib/schema";
import { feedback } from "@/lib/schema-feedback";
import { pushMarks } from "@/lib/schema-push";
import { playerReads } from "@/lib/schema-squads";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
// The real clean-up, which a test makes fail once.
vi.mock("@/lib/repo/player-reads", async (original) => {
  const real = await original<typeof import("@/lib/repo/player-reads")>();
  return { ...real, clearOldPlayerRaw: vi.fn(real.clearOldPlayerRaw) };
});
vi.mock("@/lib/repo/feedback", async (original) => {
  const real = await original<typeof import("@/lib/repo/feedback")>();
  return { ...real, purgeOldFeedback: vi.fn(real.purgeOldFeedback) };
});
// The squads batch after the answer (`after`) needs a Next request: not run here.
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => undefined,
}));

const { POST } = await import("./route");

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
});

/** Sun 8 Nov 23:37 ST: the day's first read. */
const NOW = new Date("2026-11-09T01:37:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

/** The tick at `now` (the day's first read), every roster read; its answer as "day status". */
async function nightRead(now = NOW) {
  const { ctx, clock } = testContext(db);
  holder.ctx = ctx;
  clock.now = now;
  ctx.v1 = fakeV1((id) => roster(id, ago(clock.now, minutes(1))));
  const res = await POST(
    request("/api/tick", { headers: { authorization: `Bearer ${TEST_CRON_SECRET}` } }),
  );
  const body = (await res.json()) as { day: string; status: string };
  return `${body.day} ${body.status}`;
}

describe("the tick's daily jobs after the day's first read", () => {
  it("deletes app_errors rows older than 30 days (D115, 2026-11-21)", async () => {
    for (const days of [31, 29]) {
      await db
        .insert(appErrors)
        .values({ at: daysAgo(days), route: "/x", message: `route Error ${days}` });
    }

    expect(await nightRead()).toBe("2026-11-08 complete");
    expect(await db.select({ message: appErrors.message }).from(appErrors)).toEqual([
      { message: "route Error 29" },
    ]);
  });

  it("clears player reads' raw bodies older than 90 days (D132)", async () => {
    for (const days of [91, 89]) {
      await db
        .insert(playerReads)
        .values({ unionId: OWN_ALLIANCE_ID, uid: 7, readAt: daysAgo(days), rawJson: { days } });
    }

    expect(await nightRead()).toBe("2026-11-08 complete");
    const rows = await db
      .select({ rawJson: playerReads.rawJson })
      .from(playerReads)
      .orderBy(playerReads.readAt);
    expect(rows).toEqual([{ rawJson: null }, { rawJson: { days: 89 } }]);
  });

  it("deletes feedback older than 180 days (D157)", async () => {
    await db.insert(feedback).values(
      [181, 179].map((days) => ({
        area: "desk" as const,
        kind: "idea" as const,
        text: `sent ${days} days ago`,
        path: "/w/alpha",
        language: "en",
        tier: "officer" as const,
        createdAt: daysAgo(days),
      })),
    );

    expect(await nightRead()).toBe("2026-11-08 complete");
    expect(await db.select({ text: feedback.text }).from(feedback)).toEqual([
      { text: "sent 179 days ago" },
    ]);
  });

  it("deletes the claims of posted Discord answers after 2 days, and no other mark (issue 922)", async () => {
    await saveWorkspace(db, {
      unionId: OWN_ALLIANCE_ID,
      slug: "ogs",
      discordGuildId: "1",
      leaderRoleIds: [],
    });
    const [ws] = await db.select().from(workspaces);
    const mark = (key: string, days: number) => ({
      workspaceId: ws?.id ?? 0,
      key,
      value: "claimed",
      sentAt: daysAgo(days),
    });
    await db
      .insert(pushMarks)
      .values([mark("lookup-post:old", 2), mark("lookup-post:new", 1), mark("night:old", 90)]);

    expect(await nightRead()).toBe("2026-11-08 complete");
    const kept = await db.select({ key: pushMarks.key }).from(pushMarks);
    expect(kept.map((r) => r.key)).toEqual(
      expect.arrayContaining(["lookup-post:new", "night:old"]),
    );
    expect(kept.map((r) => r.key)).not.toContain("lookup-post:old");
  });
});

/** /admin's "Needs you" rows at `now`, as the page builds them, with nothing else waiting. */
async function needs(now: Date) {
  const clock = makeClock("en", "Etc/GMT+2"); // the test env's SERVER_TZ
  const cleanups = (await failedCleanups(db, now)).map((c) => ({
    ...c,
    dayText: clock.weekday(c.at),
  }));
  const rows = needsYou({
    now,
    tick: { last: now, lastText: null },
    dailyRetry: false,
    windowGaps: [],
    requests: 0,
    errors24h: 0,
    cleanups,
    workspaces: [],
    deletions: 0,
    morningQuota: null,
    todos: 0,
  });
  return rows.map((r) => [r.label, r.state, r.href]);
}

describe("a failed daily clean-up on /admin (issue 507)", () => {
  /** Mon 9 Nov 23:37 ST: the next night's first read. */
  const NEXT_NIGHT = new Date("2026-11-10T01:37:00Z");

  it("shows 'The 90-day clean-up failed' in Needs you, linked to that night's run log", async () => {
    vi.mocked(clearOldPlayerRaw).mockRejectedValueOnce(
      Object.assign(new Error("canceling statement due to statement timeout"), {
        name: "DatabaseError",
      }),
    );

    expect(await nightRead()).toBe("2026-11-08 complete");
    expect(await needs(NOW)).toEqual([
      [
        "Daily clean-up",
        "The 90-day clean-up failed on Sun, Nov 8",
        "/admin/runs/daily/2026-11-08",
      ],
    ]);
  });

  it("shows 'The 180-day feedback clean-up failed' in Needs you when the feedback purge fails (D157)", async () => {
    vi.mocked(purgeOldFeedback).mockRejectedValueOnce(new Error("connection terminated"));

    expect(await nightRead()).toBe("2026-11-08 complete");
    expect(await needs(NOW)).toEqual([
      [
        "Daily clean-up",
        "The 180-day feedback clean-up failed on Sun, Nov 8",
        "/admin/runs/daily/2026-11-08",
      ],
    ]);
  });

  it("clears the row once a later night's clean-up succeeds", async () => {
    vi.mocked(clearOldPlayerRaw).mockRejectedValueOnce(new Error("connection terminated"));
    expect(await nightRead()).toBe("2026-11-08 complete");
    // Until the next night's read, the failure still waits.
    expect((await needs(NEXT_NIGHT)).map(([label]) => label)).toEqual(["Daily clean-up"]);

    expect(await nightRead(NEXT_NIGHT)).toBe("2026-11-09 complete");
    expect(await needs(NEXT_NIGHT)).toEqual([]);
  });
});
