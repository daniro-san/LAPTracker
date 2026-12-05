// The KvK debrief's kills by 15 minutes (issue 284): the chosen slot opens who gained kills in it, in name order
// with nothing beside a name, and nobody else (D75). Invented names.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { textOf } from "@/lib/html.test-helpers";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import type { KvkDebrief } from "@/lib/private/kvk-debrief";
import { kvkSlotsWords, type KvkSlots } from "@/lib/private/kvk-debrief-slots";

import { DebriefSlots } from "./DebriefSlots";

const t = WORKSPACE_DICTIONARIES.en;
const at = (hhmm: string) => new Date(`2026-11-21T${hhmm}:00Z`);
const slot = (from: string, to: string, kills: number) => ({
  from: at(from),
  to: at(to),
  kills,
  alliances: 1,
  state: "moved" as const,
  parts: [],
});

describe("DebriefSlots (issue 284)", () => {
  it("lists only the chosen slot's members with kills there, in name order, with no figure beside a name", () => {
    const slots: KvkSlots = {
      pulse: [slot("12:00", "12:15", 5), slot("12:15", "12:30", 900)],
      who: [[3], [2, 1]],
      rest: 0,
    };
    const thanks = [
      { uid: 1, name: "Invented Ash", gain: 400 },
      { uid: 2, name: "Invented Birch", gain: 505 },
      { uid: 3, name: "Invented Cedar", gain: 0 },
    ].map((p) => ({ ...p, switched: false, might: null, mud: null }));
    const d = { thanks, slots } as unknown as KvkDebrief;
    const open = { open: at("12:00"), close: at("16:00"), everyMin: 15 };
    const w = kvkSlotsWords(slots, 905, open, { t, language: "en" }, "UTC");
    const html = renderToStaticMarkup(
      createElement(DebriefSlots, {
        w,
        d,
        t,
        language: "en",
        everyMin: 15,
        zone: "UTC",
        pick: false,
      }),
    );
    const list = /<ul aria-label="Who gained kills, 12:15–12:30 ST \(2\)"[^>]*>(.*?)<\/ul>/.exec(
      html,
    );
    expect(list?.[0]).toMatch(/class="ph-no-capture/);
    const names = [...(list?.[1] ?? "").matchAll(/<bdi[^>]*>([^<]*)<\/bdi>/g)].map((m) => m[1]);
    expect(names).toEqual(["Invented Ash", "Invented Birch"]);
    expect(textOf(list?.[1] ?? "")).not.toMatch(/\d/);
    expect(html).not.toContain("Invented Cedar");
  });
});
