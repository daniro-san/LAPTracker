import { describe, expect, it } from "vitest";

import { sanitiseEvent } from "./sanitise";

const HOST = "https://laptracker-inky.vercel.app";

describe("PostHog before_send (D77)", () => {
  it("cuts the query string and hash from every URL-like property and drops what the SDK read from a query", () => {
    const out = sanitiseEvent(
      {
        event: "$autocapture",
        properties: {
          $current_url: `${HOST}/players?q=Ana#top`,
          $pathname: "/players",
          $referrer: "https://discord.com/channels/1?x=2",
          $initial_current_url: `${HOST}/events/compare?a=1&b=2`,
          $prev_pageview_pathname: "/players?q=Ana",
          $session_entry_url: `${HOST}/w/ogs/members?f=checkin&q=Ana`,
          $external_click_url: "https://example.com/p?ref=Ana",
          $elements_chain: 'a:attr__href="/players?q=Ana"href="/players?q=Ana"nth-child="1"',
          $elements: [
            { tag_name: "a", attr__href: "/events/compare?a=1#b" },
            { tag_name: "a", attr__href: "/w/ogs/members?f=r4&q=Ana" },
          ],
          $el_text: "Compare",
          $session_entry_utm_source: "discord",
          $session_entry_gclid: "abc",
          ph_keyword: "Ana",
        },
        $set_once: { $initial_referrer: "https://www.google.com/search?q=Ana" },
      },
      "/players",
    );
    expect(out.properties).toMatchObject({
      $current_url: `${HOST}/players`,
      $pathname: "/players",
      $referrer: "https://discord.com/channels/1",
      $initial_current_url: `${HOST}/events/compare`,
      $prev_pageview_pathname: "/players",
      $session_entry_url: `${HOST}/w/ogs/members`,
      $external_click_url: "https://example.com/p",
      $elements_chain: 'a:attr__href="/players"href="/players"nth-child="1"',
      $elements: [
        { tag_name: "a", attr__href: "/events/compare" },
        { tag_name: "a", attr__href: "/w/ogs/members" },
      ],
      $el_text: "Compare",
    });
    expect(out.properties).not.toHaveProperty("$session_entry_utm_source");
    expect(out.properties).not.toHaveProperty("$session_entry_gclid");
    expect(out.properties).not.toHaveProperty("ph_keyword");
    expect(out.$set_once).toEqual({ $initial_referrer: "https://www.google.com/search" });
    expect(JSON.stringify(out)).not.toMatch(/[?#]/);
  });

  it("names the area and the workspace from the event's own path, else the page's", () => {
    const area = (path: string, current = "/"): Record<string, unknown> =>
      sanitiseEvent({ event: "$pageview", properties: { $pathname: path } }, current).properties;
    expect(area("/")).toMatchObject({ area: "public" });
    expect(area("/players/42")).toMatchObject({ area: "public" });
    expect(area("/admin/members")).toMatchObject({ area: "admin" });
    expect(area("/w/ogs/members")).toMatchObject({ area: "workspace", workspace: "ogs" });
    expect(area("/")).not.toHaveProperty("workspace");
    expect(area("/")).not.toHaveProperty("section");
    // D115: the tab, from a closed list, never a member id or a draft number.
    expect(area("/w/ogs").section).toBe("home");
    expect(area("/w/ogs/members/12345").section).toBe("members");
    expect(area("/w/ogs/board").section).toBe("board");
    expect(area("/w/ogs/12345").section).toBe("other");
    expect(area("/admin").section).toBe("home");
    // Issue 1064: the newer tabs, and Calendar's KvK plan, caravans and garrison as sections of their own.
    for (const tab of ["insights", "settings", "plans", "recruit", "requests", "whats-new"])
      expect(area(`/w/ogs/${tab}`).section).toBe(tab);
    expect(area("/w/ogs/insights/debrief").section).toBe("insights");
    expect(area("/w/ogs/calendar/kvk").section).toBe("kvk-plan");
    expect(area("/w/ogs/calendar/caravans").section).toBe("caravans");
    expect(area("/w/ogs/calendar/garrison").section).toBe("garrison");
    expect(area("/w/ogs/calendar").section).toBe("calendar");
    expect(area("/w/ogs/calendar/12345").section).toBe("calendar");
    const snapshot = sanitiseEvent({ event: "$snapshot", properties: {} }, "/w/ogs?e=denied");
    expect(snapshot.properties).toMatchObject({ area: "workspace", workspace: "ogs" });
  });

  it("sends no workspace, alliance or desk language off the workspace, whatever the SDK still holds (issues 452, 1064)", () => {
    const held = { workspace: "ogs", alliance: "OGs", language: "fr" };
    for (const path of ["/players", "/admin/members"]) {
      const out = sanitiseEvent(
        { event: "$pageview", properties: { ...held, $pathname: path } },
        path,
      );
      expect(out.properties).not.toHaveProperty("workspace");
      expect(out.properties).not.toHaveProperty("alliance");
      expect(out.properties).not.toHaveProperty("language");
    }
    const desk = sanitiseEvent(
      { event: "$pageview", properties: { ...held, $pathname: "/w/ogs/thefts" } },
      "/",
    );
    expect(desk.properties).toMatchObject({ workspace: "ogs", alliance: "OGs", language: "fr" });
  });

  it("sends an exception as a fixed description, its type, our own frames' places and where it came from (D115, issue 979)", () => {
    const out = sanitiseEvent(
      {
        event: "$exception",
        properties: {
          $pathname: "/w/ogs/thefts",
          $current_url: `${HOST}/w/ogs/thefts?m=4242`,
          $exception_list: [
            {
              type: "TypeError",
              value: "byName.Bramble is undefined",
              stacktrace: {
                frames: [
                  {
                    filename: `${HOST}/w/ogs/thefts?m=4242`,
                    lineno: 1,
                    colno: 9,
                    function: "global code",
                  },
                  {
                    filename: `${HOST}/_next/static/chunks/0a1b.js?v=1`,
                    lineno: 3,
                    colno: 40,
                    function: "Object.Bramble",
                    chunk_id: "c-1",
                  },
                ],
              },
            },
          ],
          $exception_values: ["byName.Bramble is undefined"],
          $exception_message: "byName.Bramble is undefined",
        },
      },
      "/w/ogs/thefts",
    ).properties;
    const missing = "read a property of a missing value";
    expect(out.$exception_list).toEqual([
      {
        type: "TypeError",
        value: missing,
        stacktrace: {
          frames: [
            { function: "global code", filename: "<page>", lineno: 1, colno: 9, in_app: false },
            {
              function: "?",
              filename: `${HOST}/_next/static/chunks/0a1b.js`,
              lineno: 3,
              colno: 40,
              chunk_id: "c-1",
              in_app: true,
            },
          ],
        },
      },
    ]);
    expect(out.$exception_values).toEqual([missing]);
    expect(out.$exception_message).toBe(missing);
    expect(out).toMatchObject({ area: "workspace", section: "thefts", error_source: "app" });
    // Without a list to rebuild them from, the SDK's copies of the message go.
    const bare = sanitiseEvent(
      { event: "$exception", properties: { $exception_message: "byName.Bramble is undefined" } },
      "/w/ogs/thefts",
    ).properties;
    expect(bare).not.toHaveProperty("$exception_message");
  });
});
