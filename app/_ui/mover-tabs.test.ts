import { describe, expect, it } from "vitest";

import { firstTab, type MoverItem, type MoverScope } from "./mover-lists";

const row = { key: "1" } as MoverItem;
const scope = (lists: MoverScope["lists"]) =>
  ({ key: "members", title: null, lists }) as MoverScope;

describe("the tab Biggest changes opens on", () => {
  it("is the first one with a row in any of its lists", () => {
    const lists = { mightGains: [], mightLosses: [], killsGains: [row] };
    expect(firstTab([scope({ ...lists, killsGains: [] }), scope(lists)])).toBe("killsGains");
    expect(firstTab([scope({ ...lists, mightLosses: [row] })])).toBe("mightLosses");
  });

  it("is the first tab when every list is empty", () => {
    expect(firstTab([scope({ mightGains: [], killsGains: [] })])).toBe("mightGains");
  });
});
