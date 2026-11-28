import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";

import { AlliancePageLink, InEventLink } from "./AllianceEventLinks";
import { allianceHref } from "./AllianceRows";
import type { Clock } from "./format";

const clock = { weekday: () => "Sat, Nov 21" } as unknown as Clock;
const at = new Date("2026-11-21T14:00:00Z");

describe("the alliance and event link pair (issue 898)", () => {
  it("the alliance page links to its page for the event, named by its label", () => {
    const event = { id: 12, name: "KvK 12-11", manual: false, eventAtUtc: at };
    const html = renderToStaticMarkup(
      createElement(InEventLink, { event, unionId: 7, clock, copy: en }),
    );
    expect(html).toContain('href="/events/12/alliances/7"');
    expect(html).toContain("In KvK 12-11");
    expect(html).toContain("min-h-11");
  });

  it("the event's alliance page links back to the alliance page", () => {
    const html = renderToStaticMarkup(createElement(AlliancePageLink, { unionId: 7, copy: en }));
    expect(html).toContain('href="/alliances/7"');
    expect(html).toContain("Alliance page");
    expect(html).toContain("min-h-11");
  });

  it("every /alliances row opens the alliance page", () => {
    expect(allianceHref(67_130_001)).toBe("/alliances/67130001");
  });
});
