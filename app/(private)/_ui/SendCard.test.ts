// Home's Screenshots card (issue 1233): what the import is for, and a closed fold with what it can read, the
// rankings named from the kinds that save, and what to do when a picture doesn't read.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { textOf } from "@/lib/html.test-helpers";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import { SendCard } from "./ToReview";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

describe("Home's Screenshots card", () => {
  it("says what it is for, and in a closed fold what it can read and what to do when one doesn't read", () => {
    const html = renderToStaticMarkup(
      createElement(SendCard, { slug: "ogs", t: WORKSPACE_DICTIONARIES.en, language: "en" }),
    );
    expect(html).not.toMatch(/<details[^>]* open/);
    expect(textOf(html)).toContain(
      "Turns game screenshots into data, so nobody types the numbers. You check each one before it is saved. For rankings, turn on My Alliance first.",
    );
    const fold = textOf(html.slice(html.indexOf("<details")));
    expect(fold).toContain("What it reads, and if one fails");
    expect(fold).toContain("Rankings: Alliance Duel, Donation, Might, and Kills.");
    expect(fold).toContain("A Secret Ops report. Its thefts go to Thefts.");
    expect(fold).toContain("main squad might or AD Tech %");
    expect(fold).toContain(
      "If one doesn’t read: send it again, full screen, not cropped or zoomed.",
    );
  });
});
