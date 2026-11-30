// Insights → KvK's map in use (issue 1064): one `ws_kvk_map_used` per action per page view.
import { describe, expect, it, vi } from "vitest";

const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/analytics/events", () => ({ track }));

const { mapUsed } = await import("./kvk-map-used");

describe("mapUsed (issue 1064)", () => {
  it("counts each action once per path, and again on another path", () => {
    mapUsed("follow_member", "/w/ogs/insights");
    mapUsed("follow_member", "/w/ogs/insights");
    mapUsed("timeline_step", "/w/ogs/insights");
    mapUsed("follow_member", "/w/ogs/insights/debrief");
    expect(track.mock.calls).toEqual([
      ["ws_kvk_map_used", { action: "follow_member" }],
      ["ws_kvk_map_used", { action: "timeline_step" }],
      ["ws_kvk_map_used", { action: "follow_member" }],
    ]);
  });
});
