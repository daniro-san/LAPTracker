// Text D163 amendment 2026-11-28f removed, anywhere people read about the KvK map: What's new (the owner's
// notes and the officers', in three languages) and the desk's words. Nothing says where members were at a
// reading, and nothing is said of how near the castle they are.
import { describe, expect, it } from "vitest";

import { patchNotes } from "../patch-notes";
import { WORKSPACE_DICTIONARIES } from "./dictionary";

const REMOVED = [
  /where (?:the )?members (?:were|stood)|places as of|KvK[’']s End reading, one/i,
  /near,? mid(?:-way)?,? (?:or|and) far|distance (?:to|from) the castle|(?:near|far) ring/i,
  /dashed ring/i,
  /onde os membros estavam|lugares em \{date\}/i,
  /perto, no meio (?:ou|e) longe|distância (?:até o|do) (?:ponto do )?castelo/i,
  /où étaient les membres|places au \{date\}/i,
  /près, à mi-(?:distance|chemin) (?:ou|et) loin|distance (?:au|du) (?:point du )?château/i,
];

/** Every string inside a value. */
const strings = (v: unknown): string[] =>
  typeof v === "string"
    ? [v]
    : v !== null && typeof v === "object"
      ? Object.values(v).flatMap(strings)
      : [];

describe("text about the KvK map", () => {
  it("has none of the words 28f removed, in What's new or on the desk", () => {
    const all = [...strings(patchNotes), ...strings(WORKSPACE_DICTIONARIES)];
    expect(all.length).toBeGreaterThan(1_000);
    expect(all.filter((s) => REMOVED.some((r) => r.test(s)))).toEqual([]);
  });

  it("would find each of them", () => {
    const old = [
      "where members were at the KvK's End reading",
      "each near, mid and far ring",
      "distance to the castle and last seen",
      "a dashed ring when there is no reading",
      "onde os membros estavam na leitura do Fim",
      "quem estava perto, no meio ou longe",
      "où étaient les membres au relevé de fin",
      "qui était près, à mi-distance ou loin",
    ];
    expect(old.filter((s) => !REMOVED.some((r) => r.test(s)))).toEqual([]);
  });
});
