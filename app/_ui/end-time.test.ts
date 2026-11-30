import { describe, expect, it } from "vitest";

import { endShown } from "./end-time";

const at = (hhmm: string) => new Date(`2026-11-28T${hhmm}:00Z`);

/** An End due at 16:00, with its run's time and each alliance's data time (null: a failed read). */
const shown = (run: string, read: (string | null)[]) =>
  endShown({
    afterAt: at("16:00"),
    snapshots: [
      {
        phase: "after" as const,
        startedAt: at(run),
        finishedAt: at(run),
        alliances: read.map((t) => ({
          isFresh: t !== null,
          failed: t === null,
          sourceUpdatedAt: t === null ? null : at(t),
        })),
      },
    ],
  })?.finishedAt;

describe("when the End was read", () => {
  it("is the earliest figures' own time when it was run early and then again", () => {
    expect(shown("17:01", ["13:36", "17:00", null])).toEqual(at("13:36"));
  });

  it("is its run's time when it was read at its time or late", () => {
    expect(shown("16:02", ["15:58", "16:01"])).toEqual(at("16:02"));
    expect(shown("16:30", ["16:29"])).toEqual(at("16:30"));
  });
});
