// Expand's real fullscreen (issue 1071): asked for where the element has it, and a refusal or its absence
// (an iPhone) leaves the expanded layer without an error. The layer itself is e2e/desk-map-plans.spec.ts's.
import { describe, expect, it, vi } from "vitest";

import { fullscreenOn } from "./MapExpand";

describe("Expand's fullscreen", () => {
  it("is asked for with the browser's bars hidden, and a refusal or none is no error", async () => {
    const granted = vi.fn(() => Promise.resolve());
    await fullscreenOn({ requestFullscreen: granted });
    expect(granted).toHaveBeenCalledWith({ navigationUI: "hide" });
    const refused = { requestFullscreen: () => Promise.reject(new TypeError("refused")) };
    await expect(fullscreenOn(refused)).resolves.toBeUndefined();
    await expect(fullscreenOn({} as Pick<Element, "requestFullscreen">)).resolves.toBeUndefined();
  });
});
