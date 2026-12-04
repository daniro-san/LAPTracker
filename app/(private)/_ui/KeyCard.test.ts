// Home's tracker-key card (issue 1233): with no key it says the key is optional, that daily data needs none, and
// which features read on a key, in the same words as the key card in Alliance settings.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { textOf } from "@/lib/html.test-helpers";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import { KeyCard } from "./KeyCard";

vi.mock("@/lib/env", () => ({ getEnv: () => ({ LAP_API_BASE_URL: "https://tracker.invalid" }) }));

describe("Home's tracker-key card", () => {
  it("with no key, says why the key matters, without repeating the heading's optional, and the features that read on it", () => {
    const html = renderToStaticMarkup(
      createElement(KeyCard, {
        slug: "ogs",
        t: WORKSPACE_DICTIONARIES.en,
        language: "en",
        desk: { key: "none", headroom: null },
      }),
    );
    expect(textOf(html)).toContain("Tracker key (optional)");
    expect(textOf(html)).not.toContain("Optional.");
    expect(textOf(html)).toContain(
      "Might, kills, members and events come in every day without a key. With your alliance’s own key, the desk can also read by itself: Squads from the tracker, Raid Shield check, and Recruit check.",
    );
  });
});
