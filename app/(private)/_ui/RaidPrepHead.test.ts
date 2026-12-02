// Raid prep's one count and one action (issue 910): "7 not marked · 1 without a shield · 3 shielded" and
// "Remind n"; "Show the n", "Copy n names" and the Squads off the wall switch wait under More.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import { RemindBar } from "./RaidPrepHead";
import { rollWords, type MarkRowView } from "./roll-call-data";

const t = WORKSPACE_DICTIONARIES.en;
const row = (uid: number, name: string) => ({ uid, name }) as MarkRowView;

// 11 asked: 7 not marked, 1 ✗, 3 ✓; the 8 to remind are the 7 and the ✗.
const bar = (ended: boolean) =>
  renderToStaticMarkup(
    createElement(RemindBar, {
      rows: Array.from({ length: 8 }, (_, i) => row(i + 1, `Member ${i + 1}`)),
      counts: { todo: 7, no: 1, yes: 3, all: 11 },
      ended,
      seenLeftOut: 0,
      language: "en",
      when: "reset",
      wall: false,
      onWall: () => {},
      onShow: () => {},
      words: rollWords(t),
    }),
  );

describe("Raid prep's one count and one action", () => {
  it("says the marks in one sentence, offers Remind n, and folds the other actions under More", () => {
    const html = bar(false);
    expect(html).toContain("7 not marked · 1 without a shield · 3 shielded");
    const [open, folded] = html.split("<details");
    expect(open).toContain(">Remind 8<");
    expect(open).not.toMatch(/Show the|Copy 8 names|squads off the wall/);
    expect(folded).toContain(">More<");
    expect(folded).toContain("Show the 8");
    expect(folded).toContain("Copy 8 names");
    expect(folded).toContain("Show squads off the wall");
    // Nobody seen with a shield is left out of Remind: no line about it (issue 910).
    expect(html).not.toContain("leaves out");
  });

  it("keeps Remind n as a plain chip once the raid has gone by", () => {
    expect(bar(false)).toMatch(/class="[^"]*w-full[^"]*">Remind 8</);
    expect(bar(true)).toContain(">Remind 8<");
    expect(bar(true)).not.toContain("w-full");
  });
});
