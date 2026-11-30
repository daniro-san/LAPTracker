import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";

import { eventCrumbs, EventLabel } from "./EventLabel";
import type { Clock } from "./format";

const clock = { weekday: () => "Sat, Nov 7" } as unknown as Clock;
const at = new Date("2026-11-07T14:00:00Z");
const html = (event: { name: string; manual: boolean }) =>
  renderToStaticMarkup(
    createElement(EventLabel, { event: { ...event, eventAtUtc: at }, clock, copy: en }),
  );

describe("EventLabel", () => {
  it("names an event by its title, as text, and by 'Event · date' while it keeps its generated name", () => {
    expect(html({ name: "Saturday Event 2026-11-07", manual: false })).toBe("Event · Sat, Nov 7");
    expect(html({ name: "KvK 12-11", manual: false })).toBe("KvK 12-11");
    expect(html({ name: "<b>teste</b>", manual: true })).toBe("&lt;b&gt;teste&lt;/b&gt;");
  });

  it("builds /events/[id]'s breadcrumb: Events, linked to /events, then the event as the page itself (issue 1065)", () => {
    const e = { name: "KvK 12-11", manual: false, eventAtUtc: at };
    expect(eventCrumbs(e, clock, en)).toEqual([
      { key: "events", href: "/events", label: "Events" },
      { key: "event", label: "KvK 12-11" },
    ]);
  });
});
