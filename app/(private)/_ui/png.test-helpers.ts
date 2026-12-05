// A recording Canvas 2D for the PNG tests (map-plan-png, war-room-png): the DOM, getComputedStyle and Path2D
// stubbed, every text drawn with its font, and each engraving's path by its first letters. The test undoes
// the stubs with `vi.unstubAllGlobals()`.
import { vi } from "vitest";

export function recordingCanvas() {
  const drawn: { text: string; font: string }[] = [];
  const state: Record<string, unknown> = { font: "10px serif" };
  const px = () => Number(/(\d+)px/.exec(String(state.font))?.[1] ?? 10);
  const ctx = new Proxy(state, {
    get: (o, k) => {
      if (k === "fillText")
        return (text: string) => void drawn.push({ text, font: String(o.font) });
      if (k === "measureText") return (text: string) => ({ width: 0.55 * px() * text.length });
      if (k === "fill")
        return (path?: { d: string }) =>
          void (path && drawn.push({ text: `path:${path.d.slice(0, 12)}`, font: "" }));
      return k in o ? o[k as string] : () => undefined;
    },
    set: (o, k, v) => {
      o[k as string] = v;
      return true;
    },
  });
  const el = { getContext: () => ctx, style: {}, remove: () => undefined, append: () => undefined };
  vi.stubGlobal("document", {
    createElement: () => ({ ...el }),
    body: { append: () => undefined },
  });
  vi.stubGlobal("getComputedStyle", () => ({ color: "currentColor", fontFamily: "serif" }));
  vi.stubGlobal(
    "Path2D",
    class {
      constructor(readonly d: string) {}
    },
  );
  return drawn;
}
