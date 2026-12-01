// A Fighting in the mud reading row on the KvK debrief (issue 1114): it opens to its groups of names, an empty
// group shows nothing, and a reading that names nobody does not open. Invented names.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import { MudReadingRow } from "./DebriefMud";

const t = WORKSPACE_DICTIONARIES.en;
const row = (who: Parameters<typeof MudReadingRow>[0]["who"]) =>
  renderToStaticMarkup(
    createElement(MudReadingRow, { who, t, pick: true, children: "12:15 ST · fight" }),
  );

describe("MudReadingRow (issue 1114)", () => {
  it("shows a group only when it names someone, and opens only when a group does", () => {
    const html = row({
      inMud: [{ uid: 1, name: "Invented A" }],
      outside: [],
      unknownPlace: [{ uid: 2, name: "Invented B" }],
    });
    expect(html).toMatch(/^<details/);
    expect(html).toContain("In the mud (1)");
    expect(html).toContain("Fighting, place unknown (1)");
    expect(html).not.toContain("Fighting outside");
    expect(html).toMatch(/class="ph-no-capture[^"]*"/);
    expect(html.match(/data-map-pick="\d+"/g)).toEqual(['data-map-pick="1"', 'data-map-pick="2"']);

    const nobody = row({ inMud: [], outside: [], unknownPlace: [] });
    expect(nobody).not.toContain("<details");
    expect(nobody).toContain("12:15 ST · fight");
  });
});
