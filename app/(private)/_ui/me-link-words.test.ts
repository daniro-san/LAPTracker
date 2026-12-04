// A member's own link controls get only their own words (issue 953): MeLink is a client component, so what
// it is given is in the page's payload. Invented names.
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  WORKSPACE_DICTIONARIES,
  WORKSPACE_LANGUAGES,
  type WorkspaceDictionary,
} from "@/lib/private/dictionary";

import { meLinkWords } from "./me-link-words";
import { MeLink } from "./MeLink";

// An answer refreshes the page through the router, which a static render has not mounted.
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

const player = (uid: number, name: string) => ({ uid, name, rank: "R3", might: 4_200_000 });
const STATES: ComponentProps<typeof MeLink>["state"][] = [
  { kind: "pick", picker: { suggestions: [player(1, "Bramble")], roster: [player(2, "Fern")] } },
  { kind: "pick", picker: { suggestions: [], roster: [player(2, "Fern")] } },
  { kind: "pending" },
  { kind: "linked" },
];

const render = (t: WorkspaceDictionary, state: (typeof STATES)[number]) =>
  renderToStaticMarkup(
    createElement(MeLink, { slug: "lnk", t: meLinkWords(t), language: "en", state }),
  );

describe("a member's own link controls", () => {
  it("render every state as they would with the whole dictionary, so no word they use is left out", () => {
    const t = WORKSPACE_DICTIONARIES.en;
    for (const state of STATES) {
      const whole = renderToStaticMarkup(
        createElement(MeLink, { slug: "lnk", t, language: "en", state }),
      );
      expect(render(t, state)).toBe(whole);
    }
  });

  it("have a word for each of their keys in every language, never an empty one", () => {
    for (const language of WORKSPACE_LANGUAGES) {
      for (const [key, word] of Object.entries(meLinkWords(WORKSPACE_DICTIONARIES[language]))) {
        expect(word, `${language} ${key}`).toMatch(/\S/);
      }
    }
  });

  it("are given no officer word", () => {
    const t = WORKSPACE_DICTIONARIES.en;
    const sent = JSON.stringify(meLinkWords(t));
    expect(sent).toContain(t["profile.me.confirm"]);
    for (const word of [t["settings.link"], t["profile.title"]]) expect(sent).not.toContain(word);
  });
});
