import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { inventedName, neutraliseFixture } from "./neutralise-fixture";

describe("neutraliseFixture", () => {
  it("neutralises the five keys at every depth, keeps every key and leaves other bytes as they were", () => {
    const real =
      '{"power":0.0,"members":[{"uid":7,"name":"x","x":412,"y":977,"online":true,"last_online_at":1731700000,' +
      '"joined_at":"2026-01-02","daily_tech":5,"nested":{"x":-3.5,"online":null}}],"rosters":[{"y":8,"online":false}]}';
    const neutral = neutraliseFixture(real);
    expect(neutral).toBe(
      '{"power":0.0,"members":[{"uid":7,"name":"x","x":0,"y":0,"online":false,"last_online_at":0,' +
        '"joined_at":"","daily_tech":5,"nested":{"x":0,"online":null}}],"rosters":[{"y":0,"online":false}]}',
    );
    const keys = (text: string) => [...text.matchAll(/"([a-z_]+)":/g)].map((m) => m[1]);
    expect(keys(neutral)).toEqual(keys(real));
  });

  it("leaves key-like text inside a string value alone, escaped quotes included", () => {
    // An odd number of escaped quotes: a reader that ignores escapes loses its place and leaves the real x as it was.
    const real = String.raw`{"note":"a 6\" sign reads \"x\": 1","x":9}`;
    expect(JSON.parse(real)).toEqual({ note: 'a 6" sign reads "x": 1', x: 9 });
    expect(neutraliseFixture(real)).toBe(String.raw`{"note":"a 6\" sign reads \"x\": 1","x":0}`);
  });

  it("invents player names from the player id, in the same shape, and leaves alliance names alone", () => {
    const real =
      '{"name":"Wild Geese","leader_id":7,"leader_name":"Ölga_42•","members":[{"uid":7,"nick_name":"Ölga_42•"},' +
      '{"uid":8,"nick_name":"Пётр"}],"boards":[{"alliance":false,"rows":[{"id":8,"name":"Пётр"}]},' +
      '{"alliance":true,"rows":[{"id":3,"name":"Wild Geese"}]}]}';
    const olga = inventedName("Ölga_42•", 7);
    const petr = inventedName("Пётр", 8);
    expect(olga).toMatch(/^Ö[a-z]{3}_[0-9]{2}•$/);
    expect(petr).toMatch(/^[А-Я][а-я]{3}$/);
    expect(neutraliseFixture(real)).toBe(
      real.replaceAll("Ölga_42•", olga).replaceAll("Пётр", petr),
    );
    expect(inventedName(olga, 7)).toBe(olga);
  });
});

describe("the recorded fixtures (D76)", () => {
  it("have all gone through the neutraliser, so no real name or private value is left", () => {
    const root = join(import.meta.dirname, "../fixtures");
    const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter(
      (f) => f.endsWith(".json") && !f.startsWith("screenshots"),
    );
    expect(files.length).toBeGreaterThan(60);
    const changed = files.filter((f) => {
      const text = readFileSync(join(root, f), "utf8");
      return neutraliseFixture(text) !== text;
    });
    expect(changed, "Run scripts/neutralise-fixture.ts on these files.").toEqual([]);
  });
});
