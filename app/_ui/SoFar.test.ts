import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";
import type { EventProgress } from "@/lib/queries";

import type { Clock } from "./format";
import { nextAhead, waitText } from "./SoFar";

const at = (hhmm: string) => new Date(`2026-11-28T${hhmm}:00Z`);
const clock = { hhmm: (d: Date) => d.toISOString().slice(11, 16) } as unknown as Clock;

describe("what the event waits for, on every page", () => {
  for (const [name, progress, text, next] of [
    ["a time ahead", { asOf: "15:50", next: "16:00" }, "next reading 16:00", "16:00"],
    ["a time that has passed", { asOf: "16:01", next: "16:00" }, "reading due 16:00", null],
    [
      "an overdue slot",
      { asOf: "12:34", next: "12:45", overdue: "12:30" },
      "reading due 12:30",
      null,
    ],
    ["the End's first run", { asOf: "16:01", next: null, endRun: "running" }, "Updating now", null],
    [
      "an End that was not read, while the page still asks",
      { asOf: "16:09", next: null, endRun: "stopped", endMissing: true, poll: {} },
      "the End has not been read",
      null,
    ],
    [
      "an End that was not read, once the page has stopped asking",
      { asOf: "18:09", next: null, endMissing: true },
      "the End has not been read · reload the page to check again",
      null,
    ],
    ["nothing due", { asOf: "18:00", next: null }, null, null],
  ] as const) {
    it(name, () => {
      const p = {
        asOf: at(progress.asOf),
        next: progress.next && { at: at(progress.next), refreshAt: at(progress.next) },
        overdue: "overdue" in progress ? at(progress.overdue) : null,
        endRun: "endRun" in progress ? progress.endRun : null,
        endMissing: "endMissing" in progress,
        poll: "poll" in progress ? progress.poll : null,
      } as unknown as EventProgress;
      expect(waitText(p, clock, en)).toBe(text);
      expect(nextAhead(p)).toEqual(next && at(next));
    });
  }
});
