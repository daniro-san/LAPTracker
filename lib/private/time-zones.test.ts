import { describe, expect, it } from "vitest";

import { offsetMinutes } from "../zone";
import { offsetFromLocalTime, searchZones, zonesAtLocalTime, zonesNamed } from "./time-zones";

const NOW = new Date("2026-11-16T12:00:00Z");
const O = { now: NOW, serverZone: "Etc/GMT+2" };
const first = (query: string, used?: string[]) =>
  searchZones(query, { ...O, ...(used && { used }) })[0]?.id;

describe("the time-zone picker (#297)", () => {
  it("lists zones under their IANA name, with their country", () => {
    // Stable zones only: the full list follows the running ICU, which a Node patch may change.
    const all = new Map(searchZones("", O).map((z) => [z.id, z.country]));
    expect(all.get("Europe/Kyiv")).toBe("UA");
    expect(all.get("Asia/Kolkata")).toBe("IN");
    expect(all.get("America/Sao_Paulo")).toBe("BR");
    expect(all.has("Europe/Kiev")).toBe(false);
  });

  it("finds a zone by country in en, pt-BR and fr, by city, by abbreviation and by offset", () => {
    expect(first("ukraine")).toBe("Europe/Kyiv");
    expect(first("Ucrânia")).toBe("Europe/Kyiv");
    expect(first("royaume-uni")).toBe("Europe/London");
    expect(first("uk")).toBe("Europe/London");
    expect(first("Brazil -3")).toBe("America/Sao_Paulo");
    expect(first("PST")).toBe("America/Los_Angeles");
    expect(first("lond")).toBe("Europe/London");
    // Server time is UTC−2, so ST +3 is UTC+1: the fixed zone first, then the cities.
    const st = searchZones("ST +3", O);
    expect(st[0]?.id).toBe("Etc/GMT-1");
    expect(st.map((z) => z.id)).toContain("Europe/Paris");
  });

  it("lists the zones the alliance already uses first", () => {
    expect(first("", ["Asia/Manila"])).toBe("Asia/Manila");
    expect(first("eu +1", ["Europe/Rome"])).toBe("Europe/Rome");
  });

  it("finds the zones whose clock reads their time now", () => {
    expect(offsetFromLocalTime("14:05", NOW)).toBe(120);
    expect(offsetFromLocalTime("01:00", NOW)).toBe(-660);
    expect(zonesAtLocalTime("09:00", O).map((z) => z.id)).toContain("America/Sao_Paulo");
  });

  it("reads the time zones the sheets wrote", () => {
    const named = (text: string) => zonesNamed(text, NOW, "Etc/GMT+2");
    expect(named("US - CST")).toMatchObject({ sure: true, via: "abbreviation" });
    expect(named("US - CST").zones[0]).toBe("America/Chicago");
    expect(named("UK - GMT").zones[0]).toBe("Europe/London");
    expect(named("Belgium")).toMatchObject({ sure: true, zones: ["Europe/Brussels"] });
    expect(named("ST +3")).toMatchObject({ sure: true, zones: ["Etc/GMT-1"] });
    expect(named("somewhere nice").zones).toEqual([]);
  });

  it("gives each zone's offset in minutes across a daylight-saving change (issue 1213)", () => {
    const offsets = (zone: string, ...times: string[]) =>
      times.map((t) => offsetMinutes(zone, new Date(t)));
    expect(offsets("Etc/GMT+2", "2026-01-15T00:00:00Z", "2026-07-15T00:00:00Z")).toEqual([
      -120, -120,
    ]);
    expect(
      offsets(
        "America/New_York",
        "2026-03-08T06:59:00Z",
        "2026-03-08T07:00:00Z",
        "2026-11-01T05:59:00Z",
        "2026-11-01T06:00:00Z",
      ),
    ).toEqual([-300, -240, -240, -300]);
    expect(
      offsets(
        "Australia/Sydney",
        "2026-10-03T15:59:00Z",
        "2026-10-03T16:00:00Z",
        "2026-04-04T15:59:00Z",
        "2026-04-04T16:00:00Z",
      ),
    ).toEqual([600, 660, 660, 600]);
    expect(offsets("Australia/Lord_Howe", "2026-10-03T15:29:00Z", "2026-10-03T15:30:00Z")).toEqual([
      630, 660,
    ]);
    expect(offsets("Asia/Kathmandu", "2026-06-01T00:00:00Z")).toEqual([345]);
    expect(offsets("America/St_Johns", "2026-01-15T00:00:00Z", "2026-07-15T00:00:00Z")).toEqual([
      -210, -150,
    ]);
    expect(offsets("UTC", "2026-04-04T16:00:00Z")).toEqual([0]);
  });
});
