// Test-only: the invented event of app/_ui/event-gains*.test.ts (D173, issue 929) and the End's run finishing.
import { vi } from "vitest";

import { testContext } from "@/lib/app-context.test-helpers";
import type { Db } from "@/lib/db";
import { eventImage } from "@/lib/event-image";
import type { KillsReading } from "@/lib/kills";
import { notifyFinished } from "@/lib/run-notify";

export const DAY = 1;
export const T0 = Date.UTC(2026, 0, 1 + DAY, 12);
export const at = (minutes: number) => T0 + minutes * 60_000;
type Members = [uid: number, kills: number | null][];
export const row = (unionId: number, minutes: number, members: Members) => ({
  unionId,
  tag: `T${unionId}`,
  name: `Alliance ${unionId}`,
  at: at(minutes),
  totalKills: members.reduce((s, [, k]) => s + (k ?? 0), 0),
  members: members.map(([uid, kills]) => ({ uid, name: `P${uid}`, kills })),
});
export const slot = (minutes: number) => new Date(at(minutes)).toISOString().slice(0, 16) + "Z";

/**
 * Alliance 1: 11 stays (+100 at the End), 12 leaves, 13 joins with 5M lifetime kills, 14's kills are unknown at
 * the End, and 21 switches in from alliance 2. Alliance 2: 22 stays (+60). Alliance 3: 31 stays (+30), and the
 * newest sample missed it.
 */
export const READINGS: KillsReading[] = [
  {
    key: "start",
    window: 1,
    rows: [
      row(1, 0, [
        [11, 1000],
        [12, 2000],
        [14, 500],
      ]),
      row(2, 0, [
        [21, 3000],
        [22, 700],
      ]),
      row(3, 0, [[31, 10]]),
    ],
  },
  {
    key: slot(15),
    window: 1,
    rows: [
      row(1, 14, [
        [11, 1040],
        [12, 2000],
        [14, 520],
      ]),
      row(2, 14, [
        [21, 3005],
        [22, 710],
      ]),
      row(3, 14, [[31, 15]]),
    ],
  },
  {
    key: slot(30),
    window: 1,
    rows: [
      row(1, 29, [
        [11, 1080],
        [14, 540],
        [21, 3008],
      ]),
      row(2, 29, [[22, 720]]),
    ],
  },
  {
    key: "end",
    window: 1,
    rows: [
      row(1, 119, [
        [11, 1100],
        [13, 5_000_000],
        [14, null],
        [21, 3010],
      ]),
      row(2, 119, [[22, 760]]),
      row(3, 119, [[31, 40]]),
    ],
  },
];
/** The End's run finishing: the public message as Discord got it, and the picture's input. */
export async function finishEnd(
  db: Db,
  eventId: number,
  { window, env }: { window?: number; env?: Parameters<typeof testContext>[1] } = {},
) {
  const { ctx, posts } = testContext(db, env);
  const at = new Date(T0);
  await notifyFinished(
    ctx,
    db,
    {
      event: {
        id: eventId,
        name: `Event ${DAY}`,
        isTest: false,
        manual: false,
        postPublic: false,
        discordPublicMessageId: null,
        discordAdminMessageId: null,
        eventAtUtc: at,
        beforeAt: at,
        afterAt: new Date(at.getTime() + 2 * 3_600_000),
      },
      phase: "after",
      ...(window !== undefined && { window }),
      origin: "https://lap.test",
    },
    {
      summary: {
        snapshotId: 0,
        phase: "after",
        status: "complete",
        callsUsed: 3,
        quotaRemainingAfter: 700,
        durationMs: 1000,
        error: null,
        stale: [],
        failed: [],
      },
      startedAt: at,
      logWriteFailures: 0,
    },
  );
  return { posts, drawn: vi.mocked(eventImage).mock.calls.at(-1)?.[0] };
}
