// Insights → KvK's map card (D163 amendments 2026-11-28f and g): the note always on screen, "Tracker data from" and
// no wording that says where members were, the KvK and the reading in every link, a KvK that cannot be
// opened, the running, no-End and no-places states, the members with no marker and why, and shields gone
// after the war starts; the plot, the readout and the lists inside ph-no-capture, posthog-js's block class
// (.claude/rules/private.md). The scene is in KvkMapScene.test.ts. Invented names, places and kills.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  WORKSPACE_DICTIONARIES,
  WORKSPACE_LANGUAGES,
  type WorkspaceLanguage,
} from "@/lib/private/dictionary";
import { levelsOf } from "@/lib/private/insights-days-words";
import { kvkMapOf, type KvkMapMore, type KvkMapView } from "@/lib/private/kvk-map";
import { readingsOf, throughOf } from "@/lib/private/kvk-map-through";
import { readingOf } from "@/lib/private/kvk-reading.test-helpers";
import { fill } from "@/lib/words";

import { KvkMapCard } from "./InsightsKvkMap";
import { itemsOf } from "./kvk-map-card-data";

vi.mock("@/lib/env", () => ({ getEnv: () => ({ SERVER_TZ: "Etc/GMT+2" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

type EventReading = Parameters<typeof throughOf>[0][number];

/** 12:00 ST (UTC-2 here) on the KvK's day. */
const WAR = new Date("2026-11-21T14:00:00Z");
const at = (time: string) => new Date(`2026-11-21T${time}:00.000Z`);
const m = (uid: number, name: string, x: number | null, kills: number) => ({
  uid,
  name,
  x,
  y: x,
  kills,
  power: 1_000,
});
const START = readingOf("start", at("12:00"), [m(1, "Alder", 400, 10), m(3, "Cedar", 500, 10)]);
const SAMPLE = readingOf("sample", at("14:15"), [m(1, "Alder", 410, 15), m(2, "Birch", null, 5)]);
const END = readingOf("end", at("16:00"), [m(1, "Alder", 420, 30)]);
const EVENTS = [
  { id: 354, at: WAR, live: false },
  { id: 129, at: new Date("2026-11-14T14:00:00Z"), live: false },
];

function card(o: {
  readings?: EventReading[];
  key?: string | null;
  live?: boolean;
  more?: KvkMapMore;
  view?: KvkMapView;
  language?: WorkspaceLanguage;
  trueScale?: boolean;
}) {
  const { key = null, live = false, language = "en", trueScale = false } = o;
  const through = throughOf(o.readings ?? [START, SAMPLE, END], key);
  if (!through) throw new Error("no reading");
  const event = { id: 354, at: WAR, live };
  const view = o.view ?? {
    events: EVENTS,
    found: true,
    map: kvkMapOf(event, through, o.more),
    missing: null,
  };
  const levels = levelsOf(key ? { mapEvent: "354", reading: key, flow: "2026-11-16" } : {});
  return renderToStaticMarkup(
    createElement(KvkMapCard, {
      view,
      levels,
      slug: "alpha",
      t: WORKSPACE_DICTIONARIES[language],
      language,
      trueScale,
    }),
  );
}
const SLOT = at("14:15").toISOString();

describe("the readout's lines", () => {
  const lines = (readings: EventReading[], key: string | null = null) => {
    const through = throughOf(readings, key);
    if (!through) throw new Error("no reading");
    const map = kvkMapOf({ id: 354, at: WAR, live: false }, through, {
      scans: key === "start" ? [{ uid: 1, shielding: 1, scanAt: at("09:40") }] : null,
    });
    const t = WORKSPACE_DICTIONARIES.en;
    return itemsOf({ map, t, language: "en", zone: "Etc/GMT+2" }).map((i) => i.line);
  };
  const reading = (kind: "start" | "sample", time: string, kills: [number, number]) =>
    readingOf(kind, at(time), [m(1, "Alder", 400, kills[0]), m(2, "Birch", null, kills[1])]);
  const start = reading("start", "12:00", [10, 10]);

  it("say no kills once, and no zero beside it", () => {
    const [none, some] = lines([
      start,
      reading("sample", "14:15", [10, 15]),
      reading("sample", "14:30", [10, 25]),
    ]);
    expect(none).toBe("Last known place: X 400, Y 400 · No kills gained");
    expect(some).toBe(
      "no place stored at this reading · 1 to 15 kills gained · +15 kills since Start · +10 since the previous reading",
    );
  });

  it("write nothing since a previous reading that is not there, nor any kills at Start", () => {
    const joined = { ...reading("sample", "14:15", [15, 15]), members: [m(3, "Cedar", 500, 99)] };
    const [, , cedar] = lines([
      start,
      {
        ...joined,
        members: [...(reading("sample", "14:15", [15, 15]).members ?? []), ...joined.members],
      },
    ]);
    expect(lines([start, reading("sample", "14:15", [15, 10])])[0]).toContain("+5 kills since");
    expect(cedar ?? "").not.toContain("+0");
    expect(lines([start, reading("sample", "14:15", [15, 10])], "start")).toEqual([
      "Last known place: X 400, Y 400 · shield seen, shield scan of Sat, Nov 21, 07:40 ST",
      "no place stored at this reading",
    ]);
  });

  it("at true scale, say how far the place is from the mud, and a repeated place only as the same place as the last reading (issue 1044)", () => {
    const mudLines = (readings: EventReading[]) => {
      const through = throughOf(readings, null);
      if (!through) throw new Error("no reading");
      const map = kvkMapOf({ id: 354, at: WAR, live: false }, through);
      const t = WORKSPACE_DICTIONARIES.en;
      return itemsOf({ map, t, language: "en", zone: "Etc/GMT+2" }).map((i) => i.mudLine);
    };
    const moved = readingOf("sample", at("14:15"), [m(1, "Alder", 470, 10)]);
    const [repeated] = mudLines([start, reading("sample", "14:15", [10, 15])]);
    // 400 is 50 tiles short of the mud's square (450–550) on both axes.
    expect(repeated).toBe(
      "Last known place: X 400, Y 400 · 50 tiles from the mud · same place as the last reading · No kills gained",
    );
    expect(mudLines([start, moved])[0]).toBe("Last known place: X 470, Y 470 · In the mud");
    expect(mudLines([start])[0]).toBe("Last known place: X 400, Y 400 · 50 tiles from the mud");
    expect(repeated).not.toMatch(/still|not mov|stay/i);
    // A member with no place has no such line.
    expect(mudLines([start])[1]).toBeUndefined();
  });
});

describe("the KvK map card", () => {
  it("always shows the note, outside anything to open, and says what the time is", () => {
    for (const language of WORKSPACE_LANGUAGES) {
      const html = card({ language });
      const note = WORKSPACE_DICTIONARIES[language]["insights.map.note"];
      const before = html.slice(0, html.indexOf(note.slice(0, 40)));
      expect(before.length).toBeLessThan(html.length);
      expect(before.split("<details").length).toBe(before.split("</details>").length);
    }
    const html = card({});
    expect(html).toContain(
      "Tracker data from Sat, Nov 21, 14:00 ST: its last update for this alliance. This is not the time of the places.",
    );
    expect(html).toContain(
      "Kills are counted from the Start reading (tracker data from 10:00 ST).",
    );
    expect(html).not.toMatch(/Where members were|Places as of|End reading\b|Near|Mid-way|distance/);
  });

  it("opens with nobody selected, with the rest under the map and no castle point to type", () => {
    const html = card({ more: { shieldNote: "after" } });
    expect(html).toMatch(/aria-live="polite"[^>]*>Tap a house or use Find<\/p>/);
    expect(html).not.toMatch(/data-selected|stroke-seal/);
    const plot = html.indexOf("data-level");
    for (const above of ["Tracker data from", "data-note"])
      expect(html.indexOf(above)).toBeLessThan(plot);
    for (const below of ["Kills are counted from", "Shields are not shown", "Fit centres the map"])
      expect(html.indexOf(below)).toBeGreaterThan(plot);
    expect(html).not.toMatch(/Castle point|kvk-castle/);
  });

  it("puts the KvK and the reading in every link, with the other levels kept", () => {
    const html = card({ key: SLOT });
    expect(html).toContain(
      'href="/w/alpha/insights?flow=2026-11-16&amp;mapEvent=354&amp;reading=start#insights-kvk-map"',
    );
    expect(html).toContain("mapEvent=354&amp;reading=end#insights-kvk-map");
    expect(html).toMatch(/<option value="1"[^>]*>12:15<\/option>/);
    expect(html).toMatch(/<option value="1"[^>]*>Sat, Nov 14<\/option>/);
  });

  it("shows a notice and no map for a KvK it cannot open", () => {
    const html = card({ view: { events: EVENTS, found: false, map: null, missing: null } });
    expect(html).toContain("That KvK is not available here, so no map is shown.");
    expect(html).toContain("Open the newest KvK");
    expect(html).not.toMatch(/<figure|Alder/);
    // Anything that is not an id is no event's id, never the newest KvK.
    expect(levelsOf({ mapEvent: "x" }).mapEvent).toBe("0");
    expect(levelsOf({ mapEvent: ["1", "2"] }).mapEvent).toBe("0");
    expect(levelsOf({}).mapEvent).toBeNull();
  });

  it("says why each member with no marker has none, inside ph-no-capture", () => {
    const html = card({ key: SLOT });
    expect(html).toMatch(/<figure class="ph-no-capture /);
    expect(html).toMatch(
      /<details class="group\/set ph-no-capture[^>]*><summary[^>]*>No place stored at this reading \(1\)/,
    );
    expect(html).toContain("Not in this reading (1)");
    // With no usable reading it is the alliance's that is missing, not the member's.
    const missed = card({ readings: [START, readingOf("sample", at("14:15"), null)] });
    expect(missed).toContain("No usable reading (2)");
    expect(missed).not.toContain("in this reading");
    expect(html).toContain("1 member with a last known place.");
  });

  it("says when the reading asked for is not there, with the others to choose and nobody's place", () => {
    for (const live of [true, false]) {
      const list = readingsOf([START, SAMPLE, END], at("09:00").toISOString());
      if (!list) throw new Error("no reading");
      const missing = { ...list, events: EVENTS, event: { id: 354, at: WAR, live }, refresh: null };
      const view = { events: EVENTS, found: true, map: null, missing };
      const html = card({ view, key: "start", live });
      expect(html).toContain("This reading is not available, so no map is shown.");
      expect(html).toContain("Latest reading");
      // The picker shows none of them, so each can be chosen.
      expect(html).toMatch(/<option value="-1" disabled="" selected="">—<\/option>/);
      expect(html).toMatch(/<option value="2">End 14:00<\/option>/);
      // No step from a reading that is not there.
      expect(html).not.toMatch(/aria-label="(?:Earlier|Later) reading"/);
      expect(html).not.toMatch(/<figure|Alder|data-castle|Castle point|with a last known place/);
    }
  });

  it("says when a KvK is running or has no usable End", () => {
    const running = card({ readings: [START, SAMPLE], live: true });
    expect(running).toContain("Kills so far, as of 12:15 server time (ST).");
    expect(running).not.toContain("Latest reading");
    expect(card({ readings: [START, SAMPLE], live: true, key: "start" })).toContain(
      "Latest reading",
    );
    expect(card({ readings: [START, SAMPLE] })).toContain("This KvK has no usable End reading.");
  });

  it("tells no places stored from not read, and still draws the plot", () => {
    const none = { ...START, members: [m(1, "Alder", null, 10)] };
    const later = { ...SAMPLE, members: [m(1, "Alder", null, 25)] };
    const never = card({ readings: [none, later] });
    expect(never).toContain("No places were stored for this KvK.");
    expect(never).toContain("1 member".replace("1 member", "0 members with a last known place."));
    expect(never).toContain("data-castle");
    expect(never).not.toMatch(/NaN|Infinity/);
    expect(card({ readings: [START, later] })).toContain("Places were not stored at this reading.");
    const missed = readingOf("sample", at("14:15"), null);
    // No usable row: it never says the alliance was read, and the reading has only its planned time.
    const html = card({ readings: [START, missed], live: true });
    expect(html).toContain("This alliance has no usable reading here. It was due at 12:15 ST.");
    expect(html).toMatch(/<option value="1"[^>]*>Due 12:15<\/option>/);
    expect(html).not.toMatch(/Tracker data from Sat|Kills so far/);
  });

  it("counts shields before the war, and only says they are not shown after it starts", () => {
    const scans = [{ uid: 1, shielding: 1, scanAt: at("09:40") }];
    const before = card({ key: "start", more: { scans } });
    expect(before).toContain("Shield seen (ring, with the scan’s time in ST)");
    expect(before).toContain("No reading");
    const unsure = card({ more: { scans: null, shieldNote: "unsure" } });
    expect(unsure).toContain("this reading may be from after the war started");
    expect(unsure).not.toContain("Shields are not shown after the war starts.");
    const after = card({ more: { scans: null, shieldNote: "after" } });
    expect(after).toContain("Shields are not shown after the war starts.");
    expect(after.replace("Shields are not shown after the war starts.", "")).not.toMatch(/shield/i);
  });

  it("shows the tracker's own time, not the slot, in the picker, the line, the baseline and the sheet", () => {
    const late = (r: EventReading, time: string) => ({ ...r, readAt: at(time) });
    const html = card({ readings: [late(START, "11:50"), late(SAMPLE, "14:01")], live: true });
    expect(html).toMatch(/<option value="0"[^>]*>Start 09:50<\/option>/);
    expect(html).toMatch(/<option value="1"[^>]*>12:01<\/option>/);
    expect(html).toContain("Tracker data from Sat, Nov 21, 12:01 ST");
    expect(html).toContain("Kills so far, as of 12:01 server time");
    expect(html).toContain("counted from the Start reading (tracker data from 09:50 ST)");
    // The address keeps the slot.
    const start = card({ readings: [START, late(SAMPLE, "14:01")], key: "start" });
    expect(start).toContain("reading=2026-11-21T14%3A15%3A00.000Z");
    const untimed = card({ readings: [START, { ...SAMPLE, readAt: null }], live: true });
    expect(untimed).toContain("The time of the tracker’s data is not known.");
    expect(untimed).not.toMatch(/Tracker data from Sat|Kills so far/);
  });

  it("labels the clusters with the newest update among them, and says some may be older", () => {
    const clusters = [{ unionId: 900_002, tag: "RIV", members: 94, x: 600, y: 300 }];
    expect(card({ more: { clusters, clustersAt: at("23:00") } })).toContain(
      "Other alliances: newest tracker update Sat, Nov 21, 21:00 ST; some may be older. Centre of the members’ last known places. The note about last known places applies",
    );
  });
});

describe("the true-scale flag (issue 928, kvk-map-a2)", () => {
  const view = (): KvkMapView => {
    const through = throughOf([START, SAMPLE, END], null);
    if (!through) throw new Error("no reading");
    const map = kvkMapOf({ id: 354, at: WAR, live: false }, through);
    const places = [{ x: 512, y: 470, mud: true }];
    const mud = { at: at("14:15"), inMud: 1, first: at("14:15"), last: at("14:20"), servers: [] };
    return {
      events: EVENTS,
      found: true,
      map,
      missing: null,
      mud: { ...mud, servers: [{ sid: 325, home: true, places }] },
    };
  };

  it("off, draws today's square map and the mud's dots", () => {
    const html = card({ view: view() });
    expect(html).toBe(card({ view: view(), trueScale: false }));
    expect(html).not.toContain("data-true-scale");
    expect(html).toContain("aspect-square w-full max-w-md");
    expect(html).not.toContain("data-castle-line");
  });

  it("on, leaves today's scene out (the true-scale one loads in the browser) and draws the mud as grounds", () => {
    const html = card({ view: view(), trueScale: true });
    expect(html).not.toContain("max-w-md touch-pan-y");
    // The mud's plot, engraved: the castle with its turrets, and the place as its 3 × 3 ground, not a dot.
    expect(html).toMatch(/data-ground="" x="510.5" y="-471.5" width="3" height="3"/);
    expect(html.match(/data-turret=""/g)).toHaveLength(4);
  });

  it("on, keys every engraved mark in each desk language: kills plates, rings, the castle, the mud and the dial", () => {
    for (const language of WORKSPACE_LANGUAGES) {
      const t = WORKSPACE_DICTIONARIES[language];
      const html = card({ view: view(), trueScale: true, language });
      // The End has kills: each band row with a count draws its own plate.
      const bands = (["more", "fewer", "none", "unknown"] as const).filter((b) =>
        html.includes(`data-plate="${b}"`),
      );
      expect(bands.length, language).toBeGreaterThan(0);
      for (const key of [
        "insights.map.legend.rings",
        "insights.map.legend.mud",
        "insights.map.legend.dial",
        "insights.map.legend.sheet",
        "insights.map.legend.hidden",
      ] as const)
        expect(html, `${language} ${key}`).toContain(t[key].replaceAll("'", "&#x27;"));
      expect(html).toContain(fill(t["insights.map.legend.castleA2"], { x: 500, y: 500 }));
    }
    // Off, today's legend: no plate and no mud row.
    const off = card({ view: view() });
    expect(off).not.toContain("data-plate=");
    expect(off).not.toContain(WORKSPACE_DICTIONARIES.en["insights.map.legend.mud"]);
  });
});
