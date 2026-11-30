import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { en } from "@/lib/copy";

import type { Clock } from "./format";
import { SiteHeader } from "./SiteHeader";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

const clock = { weekday: () => "Sat, Nov 7", day: () => "Nov 7" } as unknown as Clock;
const at = new Date("2026-11-07T14:00:00Z");

describe("SiteHeader", () => {
  it("marks the home event latest and links it to /, and links a newer upcoming event to its own page", () => {
    const html = renderToStaticMarkup(
      createElement(SiteHeader, {
        events: [
          {
            id: 3,
            name: "Saturday Event 2026-11-07",
            manual: false,
            eventAtUtc: at,
            sampled: true,
          },
          { id: 2, name: "Manual round 2026-11-05", manual: true, eventAtUtc: at },
        ],
        currentId: 2,
        homeId: 2,
        clock,
        copy: en,
      }),
    );
    const links = [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g)]
      .filter(([, href]) => href === "/" || href?.startsWith("/events/"))
      .map(([, href, body]) => [href, body?.includes(en.site.latest)]);
    // The logo, then the date menu (events only, issue 899), then the navigation's Ledger and, once an event
    // has 15-minute readings, its fight clock (D86).
    expect(links).toEqual([
      ["/", false],
      ["/events/3", false],
      ["/", true],
      ["/", false],
      ["/events/fight-clock", false],
    ]);
  });

  it("marks the navigation's section: Events on an event other than the home one (issue 899)", () => {
    const html = renderToStaticMarkup(
      createElement(SiteHeader, {
        events: [{ id: 3, name: "Saturday Event 2026-11-07", manual: false, eventAtUtc: at }],
        currentId: 3,
        homeId: 2,
        clock,
        copy: en,
      }),
    );
    const nav = html.slice(html.indexOf(`aria-label="${en.site.nav}"`));
    expect([...nav.matchAll(/<a [^>]*href="([^"]*)"/g)].map(([, href]) => href)).toEqual([
      "/",
      "/events",
      "/alliances",
      "/players",
    ]);
    expect(nav).toMatch(/<a aria-current="page"[^>]*href="\/events"/);
    expect(nav.match(/aria-current/g)).toHaveLength(1);
  });

  it("leaves the fight clock out while no event has 15-minute readings (issue 473)", () => {
    const html = renderToStaticMarkup(
      createElement(SiteHeader, {
        events: [{ id: 3, name: "Saturday Event 2026-11-07", manual: false, eventAtUtc: at }],
        currentId: 3,
        homeId: 3,
        clock,
        copy: en,
      }),
    );
    expect(html).not.toContain("/events/fight-clock");
  });

  it("marks Events for an event page even when it is the home event, and Ledger only where the route says so (issue 1065)", () => {
    const render = (extra: { section: "ledger" } | object = {}) =>
      renderToStaticMarkup(
        createElement(SiteHeader, {
          events: [{ id: 3, name: "KvK 12-11", manual: false, eventAtUtc: at }],
          currentId: 3,
          homeId: 3,
          ...extra,
          clock,
          copy: en,
        }),
      );
    const nav = (html: string) => html.slice(html.indexOf(`aria-label="${en.site.nav}"`));
    expect(nav(render())).toMatch(/<a aria-current="page"[^>]*href="\/events"/);
    expect(nav(render({ section: "ledger" }))).toMatch(/<a aria-current="page"[^>]*href="\/"/);
  });
});
