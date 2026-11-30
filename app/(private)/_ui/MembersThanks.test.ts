// Members' thanks box (#975, owner's choice A): every list says how many people it holds; a list of more than
// 12 starts as a closed fold whose summary is its heading, reason and count, with every name inside in name
// order; a shorter list stays open; Share stays outside every fold. Never who is missing. Invented names only.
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
  members: [],
  early: false,
  reads: [],
  thanks: {
    donors: [],
    steady: { help: named(helpers), quests: named(["Moss", "Thistle"]) },
    progress: [],
    improved: [],
  },
} as unknown as MembersView;

describe("Members' thanks lists (#975)", () => {
  it("folds a list of more than 12 behind its heading, reason and count, keeps a short one open, and Share outside", () => {
    const share = shareThanksProps({
      slug: "ogs",
      t,
      language: "en",
      view,
      today: "2026-11-25",
      switches: { board: false, writing: false, channel: null },
    });
    const html = renderToStaticMarkup(
      createElement(MembersThanks, {
        view,
        t,
        f: cardFormats("en", "Etc/GMT+2", new Date("2026-11-25T12:00:00Z")),
        share,
      }),
    );
    const fold = html.slice(html.indexOf("<details"), html.indexOf("</details>"));
    const summary = fold.slice(fold.indexOf("<summary"), fold.indexOf("</summary>"));
    expect(html.match(/<details/g)).toHaveLength(1);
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
    expect(html.indexOf("Share the thanks")).toBeGreaterThan(html.lastIndexOf("</details>"));
  });
});
