// The desk's long-list fold (#975): the first rows, then the rest in the same order in a closed native fold whose
// summary counts every row; a list of `first` rows or fewer shows whole. Invented rows.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { textOf } from "@/lib/html.test-helpers";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import { FirstThenFold, TodayThenEarlier } from "./Fold";

const t = WORKSPACE_DICTIONARIES.en;
const html = (n: number) =>
  renderToStaticMarkup(
    createElement(FirstThenFold, {
      rows: Array.from({ length: n }, (_, i) => createElement("li", { key: i }, `Row ${i + 1}`)),
      first: 3,
      t,
    }),
  );

describe("FirstThenFold (#975)", () => {
  it("shows the first rows, then the rest in order behind Show all (n), closed; a short list whole", () => {
    const long = html(5);
    const [shown = "", fold = ""] = long.split("<details");
    expect(textOf(shown)).toBe("Row 1 Row 2 Row 3");
    expect(fold).not.toMatch(/^[^>]* open/);
    const summary = fold.slice(fold.indexOf("<summary"), fold.indexOf("</summary>"));
    expect(textOf(summary)).toBe("Show all (5) Show less ▾");
    expect(textOf(fold.slice(fold.indexOf("</summary>")))).toBe("Row 4 Row 5");

    expect(html(3)).not.toContain("<details");
    expect(textOf(html(3))).toBe("Row 1 Row 2 Row 3");
  });
});

describe("TodayThenEarlier (issue 911)", () => {
  it("an empty today says so first, above the week's earlier rows in a closed Earlier this week (n)", () => {
    const html = renderToStaticMarkup(
      createElement(TodayThenEarlier, {
        ahead: [],
        earlier: ["Monday", "Tuesday"].map((d) => createElement("li", { key: d }, d)),
        summary: "Earlier this week (2)",
        none: createElement("p", null, t["roll.noneAhead"]),
      }),
    );
    const [shown = "", fold = ""] = html.split("<details");
    expect(textOf(shown)).toBe("No roll call today or later this week.");
    expect(fold).not.toMatch(/^[^>]* open/);
    expect(textOf(fold.slice(fold.indexOf("<summary")))).toBe(
      "Earlier this week (2) ▾ Monday Tuesday",
    );
  });
});
