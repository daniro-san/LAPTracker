// Insights → KvK's map (issues 791, 817, D163): the card opens at the fit level, "no reading" in the readout
// (never "unshielded"), the two "as of" lines, the readout naming the first member with ‹ › steps by name,
// and each near/mid/far row naming its members; the plot, the readout and the table sit inside
// ph-no-capture, posthog-js's block class (.claude/rules/private.md). The scene's zoom levels, Find, sheet
// and chips are in KvkMapScene.test.ts. Invented names, places and kills.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import { levelsOf } from "@/lib/private/insights-days-words";
import { kvkMapOf, kvkMapThrough } from "@/lib/private/kvk-map";

import { KvkMapCard } from "./InsightsKvkMap";
import { keepOutOf, labelsOf, type Box } from "./kvk-map-view";

vi.mock("@/lib/env", () => ({ getEnv: () => ({ SERVER_TZ: "Etc/GMT+2" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

const AT0 = new Date("2026-11-21T09:45:00Z");
const nav = { base: "/w/alpha/insights", levels: levelsOf({}) };
const map = kvkMapOf(
  {
    at: new Date("2026-11-21T14:00:00Z"),
    endAt: new Date("2026-11-21T16:00:00Z"),
    unplaced: 1,
    places: [
      { uid: 4, name: "Dawn", x: 431, y: 612, before: 50, after: 50 },
      { uid: 2, name: "Birch", x: 437, y: 618, before: 50, after: 61 },
      { uid: 3, name: "Cedar", x: 452, y: 640, before: 50, after: 97 },
      { uid: 1, name: "Alder", x: 470, y: 655, before: null, after: 70 },
    ],
  },
  { x: 440, y: 620 },
  [
    { uid: 2, shielding: 1, shieldType: 0, mapAt: new Date("2026-11-21T09:40:00Z"), readAt: AT0 },
    { uid: 3, shielding: 0, shieldType: 0, mapAt: new Date("2026-11-21T09:35:00Z"), readAt: AT0 },
  ],
);

describe("the KvK map card (issue 791, D163)", () => {
  it("opens at the fit level, names the members in a readout and each band's members, inside ph-no-capture", () => {
    const html = renderToStaticMarkup(
      createElement(KvkMapCard, {
        map,
        nav,
        slug: "alpha",
        t: WORKSPACE_DICTIONARIES.en,
        language: "en",
      }),
    );
    const figure = html.slice(html.indexOf("<figure"), html.indexOf("</figure>"));
    expect(html.match(/<figure[^>]*>/)?.[0]).toMatch(/class="ph-no-capture /);
    // The fit level first: dots, no house and no name on the plot.
    expect(figure).toContain('data-level="fit"');
    expect(figure).not.toMatch(/data-glyph=/);
    expect(html).not.toMatch(/unshielded/i);
    expect(figure).toMatch(
      /Alder<\/span> · X 470, Y 655 · Kills not known \(not in the Start reading\) · no reading/,
    );
    // Two "as of" lines: places at the End reading, shields at the newest map scan (ST is UTC-2 here).
    expect(html).toContain("Places as of Sat, Nov 21, 14:00 ST (End reading).");
    expect(html).toContain("Shields as of Sat, Nov 21, 07:40 ST (newest map scan before KvK).");
    expect(figure).toContain('aria-label="Next member by name"');
    const table = html.slice(html.indexOf("<table"), html.indexOf("</table>"));
    expect(html.match(/<table[^>]*>/)?.[0]).toMatch(/class="ph-no-capture /);
    // Kills are known for 3 members, so one a third: Birch nearest the castle point, then Dawn, then Cedar.
    expect([...table.matchAll(/<bdi[^>]*>([^<]+)<\/bdi>/g)].map((m) => m[1])).toEqual([
      "Birch",
      "Dawn",
      "Cedar",
    ]);
    expect(table).toContain("Who (1)");
  });

  it("picks a reading with ‹ › links and a select, and names who was not read then", () => {
    const at = (iso: string) => new Date(iso);
    const member = (uid: number, name: string, x: number | null, kills: number) => ({
      uid,
      name,
      x,
      y: x,
      kills,
      power: 1_000,
    });
    const through = kvkMapThrough(
      {
        at: at("2026-11-21T14:00:00Z"),
        endAt: at("2026-11-21T16:00:00Z"),
        live: null,
        readings: [
          { kind: "start", at: at("2026-11-21T14:00:00Z"), members: [member(1, "Alder", 400, 10)] },
          {
            kind: "sample",
            at: at("2026-11-21T14:15:00Z"),
            members: [member(1, "Alder", 410, 15), member(2, "Birch", null, 5)],
          },
          { kind: "end", at: at("2026-11-21T16:00:00Z"), members: [member(1, "Alder", 420, 30)] },
        ],
      },
      "2026-11-21T14:15:00.000Z",
      null,
    );
    const html = renderToStaticMarkup(
      createElement(KvkMapCard, {
        map: through,
        nav,
        slug: "alpha",
        t: WORKSPACE_DICTIONARIES.en,
        language: "en",
      }),
    );
    // ST is UTC-2 here: the sample of 14:15 UTC is 12:15 ST.
    expect(html).toContain('href="/w/alpha/insights?reading=start#insights-kvk-map"');
    expect(html).toContain('href="/w/alpha/insights#insights-kvk-map"');
    expect(html).toMatch(/<option value="1"[^>]*>12:15<\/option>/);
    expect(html).toContain("Where members were at the sample reading (12:15 ST)");
    expect(html).toMatch(
      /Alder<\/span> · X 410, Y 410 · .* · \+5 kills since Start · \+5 since the previous reading/,
    );
    expect(html).toContain("Not read at this time (1)");
    expect(html).toContain("Kills are counted from the Start reading (12:00 ST).");
    expect(html).not.toContain("So far");
    expect(html).toMatch(/<details class="group\/set ph-no-capture/);
  });
});

describe("the KvK map card while the KvK runs", () => {
  const running = (key: string | null) => {
    const at = new Date("2026-11-21T15:15:00Z");
    const start = new Date("2026-11-21T14:00:00Z");
    const map = kvkMapThrough(
      {
        at: start,
        endAt: at,
        live: { afterAt: new Date("2026-11-21T16:00:00Z") },
        readings: [
          { kind: "start", at: start, members: null },
          { kind: "sample", at, members: null },
        ],
      },
      key,
      null,
    );
    const levels = levelsOf(key ? { reading: key } : {});
    return renderToStaticMarkup(
      createElement(KvkMapCard, {
        map,
        nav: { ...nav, levels },
        slug: "alpha",
        t: WORKSPACE_DICTIONARIES.en,
        language: "en",
      }),
    );
  };

  it("says how far it goes and that the Start is missing, and draws the plot with nobody placed", () => {
    const html = running(null);
    expect(html).toContain("So far, as of 13:15 server time (ST).");
    expect(html).toContain("This alliance’s Start was not read");
    expect(html).toContain('data-level="fit"');
    expect(html).not.toMatch(/NaN|Infinity/);
    expect(html).not.toContain("Latest reading");
  });

  it("offers the way back to the newest reading when the address names one", () => {
    const html = running("start");
    expect(html).not.toContain("So far");
    expect(html).toContain("Latest reading");
    // The newest reading has an address of its own, so a shared link keeps it.
    expect(html).toContain("reading=2026-11-21T15%3A15%3A00.000Z#insights-kvk-map");
  });
});

describe("the KvK map's name labels (issue 817)", () => {
  const overlaps = (a: Box, b: Box) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it("keeps every name off the castle in a dense cluster with a member right beside it", () => {
    const castle = { cx: 50, cy: 50 };
    const spots = [
      [61, 50],
      [70, 41],
      [72, 49],
      [68, 57],
      [76, 54],
      [65, 43],
      [58, 61],
    ] as const;
    // Short names, so each member has at least one spot inside the plot that is clear of the castle.
    const names = ["Ash", "Oak", "Elm", "Fir", "Yew", "Ivy", "Bay"];
    const dots = spots.map(([x, y], i) => ({
      name: names[i] as string,
      x,
      y,
      band: null,
      shield: "unknown" as const,
    }));
    const boxes = labelsOf(
      dots,
      spots.map(([cx, cy]) => ({ cx, cy })),
      castle,
    );
    const keep = keepOutOf(castle);
    expect(boxes).toHaveLength(spots.length);
    for (const b of boxes) {
      expect(overlaps(b, keep)).toBe(false);
      expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= 100 && b.y + b.h <= 100).toBe(true);
    }
  });
});
