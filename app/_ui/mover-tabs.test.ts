import { describe, expect, it } from "vitest";

import type { KillsResult } from "@/lib/kills";
import { withMemberKills } from "@/lib/queries";

import { firstTab, memberScope, type MoverItem, type MoverScope } from "./mover-lists";

const row = { key: "1" } as MoverItem;
const scope = (lists: MoverScope["lists"]) =>
  ({ key: "members", title: null, lists }) as MoverScope;

describe("the tab Biggest changes opens on", () => {
  it("is the first one with a row in any of its lists", () => {
    const lists = { mightGains: [], mightLosses: [], killsGains: [row] };
    expect(firstTab([scope({ ...lists, killsGains: [] }), scope(lists)])).toBe("killsGains");
    expect(firstTab([scope({ ...lists, mightLosses: [row] })])).toBe("mightLosses");
  });

  it("is a KvK's Kills ▲ when it has a row, else the first with a row (issue 900)", () => {
    const lists = { mightGains: [row], mightLosses: [row], killsGains: [row] };
    expect(firstTab([scope(lists)], "killsGains")).toBe("killsGains");
    expect(firstTab([scope({ ...lists, killsGains: [] })], "killsGains")).toBe("mightGains");
  });

  it("is the first tab when every list is empty", () => {
    expect(firstTab([scope({ mightGains: [], killsGains: [] })])).toBe("mightGains");
  });
});

describe("an empty member Kills list says why (issue 1161)", () => {
  type Gain = { gain: number | null; place: [number, number] | null };
  const result = (members: Gain[], comparable = true) =>
    ({
      comparable,
      alliances: [{ unionId: 7, tag: "T7" }],
      members: members.map((m, i) => ({ ...m, uid: i + 1, name: `M${i + 1}`, from: [7], to: [7] })),
    }) as unknown as KillsResult;
  const why = (r: KillsResult | null) => memberScope(withMemberKills(null, r), null).killsWhy;

  it("by what the readings hold, and says nothing while the list has rows", () => {
    expect(why(null)).toBe("unknown");
    expect(why(result([{ gain: null, place: null }]))).toBe("unknown");
    expect(why(result([{ gain: 0, place: [1, 2] }]))).toBe("none");
    const tied = Array.from({ length: 11 }, () => ({
      gain: 5,
      place: [1, 11] as [number, number],
    }));
    expect(why(result(tied))).toBe("tied");
    expect(why(result([{ gain: 5, place: [1, 1] }]))).toBeUndefined();
  });
});
