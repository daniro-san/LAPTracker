import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";
import { coverageOf } from "@/lib/queries/coverage";

import { coverageText } from "./CoverageNote";

const tags = new Map([
  [1, "HRN"],
  [2, "OAK"],
]);

describe("the warning over a ranking that lacks alliances", () => {
  it("says how many alliances it covers and names the others, one with no row by its id", () => {
    const text = coverageText(coverageOf([1, 2, 3, 4], [2, 4]), tags, en);
    expect(text).toContain("2 of the event's 4 alliances");
    expect(text).toContain("HRN, 3");
  });

  it("says that the number is not known, and names nobody, when the event's list cannot be trusted", () => {
    expect(coverageText(coverageOf(null, [2]), tags, en)).toBe(en.ledger.coverageUnknown);
  });

  it("is not there when each alliance is, or before there are figures", () => {
    expect(coverageText(coverageOf([1, 2], [2, 1]), tags, en)).toBeNull();
    expect(coverageText(null, tags, en)).toBeNull();
  });
});
