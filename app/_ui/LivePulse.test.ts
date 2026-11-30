import { describe, expect, it } from "vitest";

import type { EventProgress } from "@/lib/queries";

import { alliancesOf } from "./LivePulse";

const pulse = (...counts: number[]) =>
  counts.map((alliances) => ({ alliances })) as unknown as EventProgress["pulse"];

describe("the number of alliances in the server pulse", () => {
  it("is a range when a bar counts fewer than another, leaving out intervals with none", () => {
    expect(alliancesOf(pulse(12, 12, 0, 11))).toBe("11–12");
    expect(alliancesOf(pulse(12, 0, 12))).toBe("12");
    expect(alliancesOf(pulse(0))).toBe("0");
  });
});
