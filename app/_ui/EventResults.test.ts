import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";

import { eventResultLinks } from "./EventResults";

const none = {
  matchup: false,
  mud: false,
  kills: true,
  movers: true,
  turnout: false,
  carried: false,
  during: false,
};

describe("eventResultLinks (issue 977, D183)", () => {
  it("links the KvK matchup and the mud only when the page has those sections", () => {
    const labels = (has: typeof none) => eventResultLinks(has, en).map((l) => l.label);
    expect(labels(none)).toEqual(["Kills by time", "Biggest changes"]);
    expect(labels({ ...none, matchup: true })).toEqual([
      "KvK matchup",
      "Kills by time",
      "Biggest changes",
    ]);
    expect(labels({ ...none, mud: true })).toEqual([
      "Mud fights",
      "Kills by time",
      "Biggest changes",
    ]);
  });

  it("puts them first, in the page's order, each to its section's heading", () => {
    const links = eventResultLinks({ ...none, matchup: true, mud: true }, en);
    expect(links.slice(0, 2)).toEqual([
      { href: "#matchup-h", label: "KvK matchup" },
      { href: "#kvk-mud-h", label: "Mud fights" },
    ]);
  });
});
