// The lines above the Members list (issue 1150): one closed fold whose summary is the week and the "as of" time,
// holding the read's source, the alliance week, the check-in line and the labels; before the first end-of-day
// read the source sentence stays above it. Invented values.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { textOf } from "@/lib/html.test-helpers";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import { MembersLead } from "./MembersLead";

const t = WORKSPACE_DICTIONARIES.en;
const NBSP = String.fromCharCode(160);
const html = (early: boolean) =>
  renderToStaticMarkup(
    createElement(MembersLead, {
      t,
      early,
      week: { from: "Nov 30", to: "Dec 6" },
      readAt: "Thu 3 Dec 23:31",
      asOf: "As of Dec 3, 23:31 ST",
      readHour: "23:30",
      allianceWeek: ["Alliance Help: 9 of 10 reached 1,000 yesterday"],
      check: { text: "Follow-up: 2 to look at", href: "/w/x/follow-up" },
    }),
  );
/** The text before the fold, its summary, and what it holds. */
const parts = (markup: string) => {
  const [before = "", fold = ""] = markup.split("<details");
  const end = fold.indexOf("</summary>");
  const text = (s: string) => textOf(s).replaceAll(NBSP, " ");
  return {
    before: text(before),
    open: /^[^>]* open/.test(fold),
    summary: text(fold.slice(fold.indexOf("<summary"), end)),
    inside: text(fold.slice(end)),
  };
};

describe("MembersLead (issue 1150)", () => {
  it("folds the source, the alliance week, the check-in line and the labels under the week and as-of", () => {
    const p = parts(html(false));
    expect(p.before).toBe("");
    expect(p.open).toBe(false);
    expect(p.summary).toBe("Week: Nov 30 – Dec 6 · As of Dec 3, 23:31 ST ▾");
    for (const line of [
      t["members.lead"],
      t["src.game"],
      "Alliance Help: 9 of 10 reached 1,000 yesterday",
      "Follow-up: 2 to look at",
      t["members.more"],
      t["members.checkinHelp"],
    ])
      expect(p.inside).toContain(line);
  });

  it("keeps the source sentence above the fold before the first end-of-day read", () => {
    const p = parts(html(true));
    expect(p.before).toContain("23:30");
    expect(p.inside).not.toContain("Follow-up: 2 to look at");
    expect(p.inside).toContain(t["members.more"]);
  });
});
