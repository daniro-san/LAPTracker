// Choose a role says only the reasons the server sent, and what to change (issue 976). Invented role names.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import { MemberRoleReasons, reasonLines } from "./MemberRoleReasons";

const t = WORKSPACE_DICTIONARIES.en;
const NONE = { above: false, powerful: [], leadership: false, managed: false };

describe("why roles are not offered", () => {
  it("with no role to give, blames the order only when nothing is below the bot", () => {
    expect(reasonLines({ ...NONE, above: true }, true, t)).toEqual([t["join.role.empty"]]);
    const [none, powerful, ...rest] = reasonLines(
      { ...NONE, powerful: ["Helpers", "Scouts"] },
      true,
      t,
    );
    expect(none).toBe(t["join.role.none"]);
    expect(powerful).toContain("@Helpers, @Scouts");
    expect(rest).toEqual([]);
    // Nothing an officer could change: create a role.
    expect(reasonLines({ ...NONE, leadership: true, managed: true }, true, t)).toEqual([
      t["join.role.none"],
      t["join.role.leadership"],
      t["join.role.managed"],
      t["join.role.create"],
    ]);
  });

  it("is an alert without a list, a closed section under one, and nothing when no role is left out", () => {
    const html = (hidden: typeof NONE, empty: boolean) =>
      renderToStaticMarkup(createElement(MemberRoleReasons, { hidden, empty, t }));
    expect(html({ ...NONE, managed: true }, true)).toMatch(/^<div role="alert"/);
    const under = html({ ...NONE, managed: true }, false);
    expect(under).toMatch(/^<details class/);
    expect(under).toContain(t["join.role.missing"]);
    expect(under).toContain(t["join.role.managed"]);
    expect(html(NONE, false)).toBe("");
  });
});
