// Issue 904: the alliance page head's "This KvK" line, on invented times. The server is UTC−2: the KvK of
// Saturday 2026-11-21 opens at 12:00 ST (14:00 UTC); 2026-12-05 is an Origin of the Curse.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { copy } from "@/lib/copy";
import { textOf } from "@/lib/html.test-helpers";
import type { KillsResult } from "@/lib/kills";
import type { EventSummary } from "@/lib/queries";

const ZONE = "Etc/GMT+2";
vi.mock("@/lib/app-context", () => ({ getAppContext: () => ({ env: { SERVER_TZ: ZONE } }) }));
vi.mock("@/lib/page", () => ({ withOwnDb: vi.fn() }));

const { thisKvkOf, ThisKvkLine } = await import("./ThisKvk");
const { makeClock } = await import("./format");

const clock = makeClock("en", ZONE);
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00Z`);
const END = {
  phase: "after",
  status: "complete",
  startedAt: at("2026-11-21", "18:00"),
  finishedAt: null,
} as unknown as EventSummary["snapshots"][number];
const KVK = {
  ...{ id: 1, name: "", manual: false, eventAtUtc: at("2026-11-21", "14:00") },
  ...{ side: "attack" as const, foughtOnServer: 324, snapshots: [END] },
};
const ORIGIN = { ...KVK, id: 2, eventAtUtc: at("2026-12-05", "02:10"), snapshots: [END] };

const gains = (gain: number | null, fromAt = at("2026-11-21", "14:00")) =>
  ({
    alliances: [
      { unionId: 7, gain, fromAt: fromAt.getTime(), toAt: at("2026-11-21", "18:00").getTime() },
    ],
  }) as unknown as KillsResult;

const line = (props: Partial<Parameters<typeof ThisKvkLine>[0]>) =>
  textOf(
    renderToStaticMarkup(
      createElement(ThisKvkLine, {
        ...{ kvk: KVK, gains: gains(1_200_000), later: [], unionId: 7, clock, copy },
        ...props,
      } as Parameters<typeof ThisKvkLine>[0]),
    ),
  );

describe("the alliance page's This KvK line (issue 904)", () => {
  it("is about the site's current event only when it is a KvK that read this alliance", () => {
    const cfg = { SERVER_TZ: ZONE };
    expect(thisKvkOf([KVK, ORIGIN], 1, 1, cfg)).toBe(KVK);
    expect(thisKvkOf([KVK, ORIGIN], 2, 2, cfg)).toBeUndefined();
    expect(thisKvkOf([KVK, ORIGIN], 1, 2, cfg)).toBeUndefined();
  });

  it("gives D173's kills gained, where it was fought and the tracker times", () => {
    const text = line({});
    expect(text).toContain("This KvK: kills gained + 1.20M");
    expect(text).toContain("Attack on server 324");
    expect(text).toContain("Tracker data:");
  });

  it("says so far while the KvK has no End, and names no side the owner left blank", () => {
    const text = line({ kvk: { ...KVK, side: null, foughtOnServer: null, snapshots: [] } });
    expect(text).toContain("This KvK so far: kills gained + 1.20M");
    expect(text).not.toContain("·");
  });

  it("says not known, never 0, for an unknown or paused gain", () => {
    for (const g of [null, gains(null)]) {
      const text = line({ gains: g });
      expect(text).toContain("This KvK: kills gained not known");
      expect(text).not.toMatch(/\b0\b/);
    }
  });

  it("adds the late-Start line when the Start was read after the KvK opened", () => {
    expect(line({ gains: gains(1_200_000, at("2026-11-21", "14:21")) })).toContain("21 min later");
  });

  it("shows nothing while the D173 switch is off", () => {
    expect(line({ gains: undefined })).toBe("");
  });
});
