// The readout under a chart (D158 rule 7 (a)): the column the address fragment names after Back, and the line
// it starts on. Invented values.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { atOf, placeOf, Readout } from "./Readout";

describe("the readout under a chart", () => {
  it("takes back only its own column from the fragment, inside the chart's columns", () => {
    expect(atOf("#at-pulse-3", "pulse", 8)).toBe(3);
    expect(atOf("#at-pulse-0", "pulse", 8)).toBe(0);
    // Past the last column, another chart's readout, or a fragment it does not own.
    for (const hash of [
      "#at-pulse-8",
      "#at-kills-3",
      "#at-pulse-",
      "#who-range-0",
      "",
      "#at-pulse-1x",
    ])
      expect(atOf(hash, "pulse", 8)).toBeNull();
  });

  it("follows its item by id when the items change, and keeps a position without one", () => {
    const items = (...ids: number[]) =>
      ids.map((id) => ({ id, label: `Invented ${id}`, line: "" }));
    expect(placeOf(items(5, 1, 2), { at: 0, id: 1 })).toBe(1);
    // Gone: nobody, never whoever took the position.
    expect(placeOf(items(5, 6, 7), { at: 2, id: 1 })).toBeNull();
    expect(placeOf(items(5), { at: null, id: undefined })).toBeNull();
    expect(placeOf([{ label: "11:00", line: "" }], { at: 0, id: undefined })).toBe(0);
  });

  it("starts on the column it is given and names it with its numbers, with 44 px steps", () => {
    const html = renderToStaticMarkup(
      createElement(Readout, {
        id: "pulse",
        items: [
          { label: "11:00–11:15", line: "4.1K kills gained · 5 alliances read" },
          { label: "11:15–11:30", line: "10.2K kills gained · 5 alliances read" },
        ],
        initial: 1,
        words: { earlier: "Earlier", later: "Later" },
        children: createElement("ul"),
      }),
    );
    expect(html).toContain("11:15–11:30</span> · 10.2K kills gained · 5 alliances read");
    expect(html).not.toContain("4.1K kills");
    // The last column has no later one: its step is off; the earlier one is on.
    expect(html).toMatch(/aria-label="Later" disabled=""/);
    expect(html).not.toMatch(/aria-label="Earlier" disabled=""/);
    expect(html.match(/min-h-11 min-w-11/g)).toHaveLength(2);
  });
});
