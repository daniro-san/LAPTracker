// Members' thanks box (#975, owner's choice A): every list says how many people it holds; a list of more than
// 12 starts as a closed fold whose summary is its heading, reason and count, with every name inside in name
// order; a shorter list stays open; Share stays outside every list fold. Never who is missing. Issue 909: the
// whole box is one closed line that says how many it thanks; a list that names every member says "Everyone (n)".
// Invented names only.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { textOf } from "@/lib/html.test-helpers";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import { cardFormats } from "@/lib/private/member-card";
import type { MembersView } from "@/lib/private/members";

import { MembersThanks } from "./MembersThanks";
import { shareThanksProps } from "./share-thanks-data";

vi.mock("@/lib/env", () => ({ getEnv: () => ({ SERVER_TZ: "Etc/GMT+2" }) }));

const t = WORKSPACE_DICTIONARIES.en;
const named = (names: string[]) => names.map((name, i) => ({ uid: i + 1, name }));
const helpers = Array.from({ length: 13 }, (_, i) => `Fern ${String(i + 1).padStart(2, "0")}`);
const view = {
  members: named(Array.from({ length: 20 }, (_, i) => `Member ${i}`)),
  early: false,
  reads: [],
  thanks: {
    donors: [],
    steady: {
      help: named(helpers),
      quests: [
        { uid: 101, name: "Moss" },
        { uid: 102, name: "Thistle" },
      ],
    },
    progress: [],
    improved: [],
  },
} as unknown as MembersView;

/** The box for `v`, as the page renders it. */
function render(v: MembersView) {
  const share = shareThanksProps({
    slug: "ogs",
    t,
    language: "en",
    view: v,
    today: "2026-11-25",
    switches: { board: false, writing: false, channel: null },
  });
  return renderToStaticMarkup(
    createElement(MembersThanks, {
      view: v,
      t,
      f: cardFormats("en", "Etc/GMT+2", new Date("2026-11-25T12:00:00Z")),
      share,
    }),
  );
}

/** The first summary's text: the box's one line. */
const line = (html: string) =>
  textOf(html.slice(html.indexOf("<summary"), html.indexOf("</summary>")));

describe("Members' thanks lists (#975)", () => {
  it("folds a list of more than 12 behind its heading, reason and count, keeps a short one open, and Share outside", () => {
    const html = render(view);
    const inner = html.slice(html.indexOf("</summary>"));
    const fold = inner.slice(inner.indexOf("<details"), inner.indexOf("</details>"));
    const summary = fold.slice(fold.indexOf("<summary"), fold.indexOf("</summary>"));
    expect(html.match(/<details/g)).toHaveLength(2);
    expect(html).not.toMatch(/<details[^>]* open/);
    expect(textOf(summary)).toBe(
      "Helped the alliance every day this week · 13 people All 1,000 Alliance Help coins on every day with a read, at least 5 days. ▾",
    );
    // Every name, in name order, in a real list inside the fold; never a number of anyone missing.
    expect([...fold.matchAll(/<bdi[^>]*>([^<]*)<\/bdi>/g)].map((m) => m[1])).toEqual(helpers);
    expect(fold).toMatch(/<ul class="ph-no-capture[^"]*">/);
    expect(textOf(html)).not.toMatch(/\bof \d|%/);
    // The short list stays open with its count, and Share comes after the folds.
    expect(html).toContain('<h3 class="font-semibold">Quests every day this week · 2 people</h3>');
    expect(html.indexOf("Share the thanks")).toBeGreaterThan(html.indexOf("</details>"));
  });
});

describe("Members' thanks line (issue 909)", () => {
  it("is one closed line that counts each person thanked once, with every list and Share inside it", () => {
    const html = render(view);
    // 13 helpers and 2 on quests, each named once: 15 of the 20 members.
    expect(line(html)).toBe("Top this week · 15 people ▾");
    expect(html).toMatch(/^<section[^>]*><details[^>]*><summary/);
    expect(html).not.toMatch(/<details[^>]* open/);
    expect(html.lastIndexOf("Share the thanks")).toBeLessThan(html.lastIndexOf("</details>"));
  });

  it("says Everyone (n) when a list names every member", () => {
    const all = named(helpers);
    const html = render({
      ...view,
      members: all,
      thanks: { ...view.thanks, steady: { help: all, quests: named(["Fern 01"]) } },
    } as MembersView);
    // The line counts people; only a list says Everyone.
    expect(line(html)).toBe("Top this week · 13 people ▾");
    expect(textOf(html)).toContain("Helped the alliance every day this week · Everyone (13)");
    expect(textOf(html)).toContain("Quests every day this week · 1 person");
  });
});
