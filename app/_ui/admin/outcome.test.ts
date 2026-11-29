// /admin's words for a refused press (D43, owner 2026-11-29).
import { describe, expect, it } from "vitest";

import { describe as words } from "./outcome";

describe("a forced or stale=1 run refused after a long wait", () => {
  it("says that nothing changed and to try again in at least 5 minutes, not that a run is in progress", () => {
    const text = words(409, { code: "snapshot_waited_too_long", snapshot_id: null }, "");
    expect(text).toContain("Nothing changed");
    expect(text).toContain("Try again in at least 5 minutes.");
    expect(text).not.toBe(words(409, { code: "snapshot_running", snapshot_id: null }, ""));
  });
});
