// Text D163 amendments 2026-11-28f and 2026-11-28g removed, anywhere people read about the KvK map: What's new (the owner's
// notes and the officers', in three languages) and the desk's words. Nothing says where members were at a
// reading, how near the castle they are, that the tracker's data time is when it was read (28g), or that a
// member or the Start "was not read": a reading can be there without them, or be stale, failed or incomplete.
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
  /tracker read at|leitura do rastreador|rastreador lido|rastreador, leitura do dia/i,
  /relevé du tracker|tracker consulté|tracker, relevé du jour/i,
  /(?:Start reading|leitura do Início|relevé de début) \(\{time\}/i,
  /^not read at this time|^não lidos? neste horário|^pas relevés? à ce moment/i,
  /Start was not read|o Início desta aliança não foi lido|le début n’a pas été relevé/i,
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
  it("has none of the words 28f and 28g removed, in What's new or on the desk", () => {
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
      "Daily tracker read at {date}, {time} ST",
      "Leitura do rastreador em {date}",
      "Relevé du tracker le {date}",
      "Kills are counted from the Start reading ({time} ST).",
      "not read at this time",
      "Not read at this time ({n})",
      "não lido neste horário",
      "Não lidos neste horário ({n})",
      "pas relevé à ce moment",
      "Pas relevés à ce moment ({n})",
      "This alliance’s Start was not read, so kills since Start are not known.",
    ];
    expect(old.filter((s) => !REMOVED.some((r) => r.test(s)))).toEqual([]);
  });
});
