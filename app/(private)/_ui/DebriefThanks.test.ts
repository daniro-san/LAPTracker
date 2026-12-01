// The KvK debrief's Thanks (#975): every thanked member stays as text in name order (D75), the first
// THANKS_FIRST outside the fold and the rest inside it, and the support line after the fold. Invented names.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import type { KvkDebrief } from "@/lib/private/kvk-debrief";

import { DebriefThanks, THANKS_FIRST } from "./DebriefThanks";

vi.mock("@/lib/env", () => ({ getEnv: () => ({ SERVER_TZ: "Etc/GMT+2" }) }));

const t = WORKSPACE_DICTIONARIES.en;
const names = Array.from(
  { length: THANKS_FIRST + 4 },
  (_, i) => `Fern ${String(i + 1).padStart(2, "0")}`,
);
const d = {
  at: new Date("2026-11-28T12:00:00Z"),
  startAt: null,
  thanks: names.map((name, i) => ({
    uid: i + 1,
    name,
    gain: (i + 1) * 1_000,
    switched: false,
    might: null,
    mud: null,
  })),
  counted: 20,
  gainers: names.length,
  gained: 78_000,
  top: null,
  mud: null,
} as unknown as KvkDebrief;

describe("DebriefThanks (#975)", () => {
  it("keeps every name and gain as text in name order, the first rows outside the fold, support after it", () => {
    const html = renderToStaticMarkup(
      createElement(DebriefThanks, { d, t, language: "en", pick: false }),
    );
    const [shown = "", fold = ""] = html.split("<details");
    const named = (s: string) => [...s.matchAll(/<bdi[^>]*>([^<]*)<\/bdi>/g)].map((m) => m[1]);
    expect(named(shown)).toEqual(names.slice(0, THANKS_FIRST));
    expect(named(fold)).toEqual(names.slice(THANKS_FIRST));
    expect(fold).toContain(`Show all (${names.length})`);
    expect(fold).toContain("+12.0K");
    expect(html.match(/<ul class="ph-no-capture[^"]*"/g)).toHaveLength(2);
    expect(fold.indexOf("</details>")).toBeLessThan(fold.indexOf(t["debrief.thanks.support"]));
  });
});
