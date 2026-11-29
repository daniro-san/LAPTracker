// Session replay and the thanks lists (issue 549): posthog-js's own recorder, the one the desk loads, records
// each list as an empty box. Under the layout's ph-mask a name is stars, but its length, its order and its
// group would still show; ph-no-capture leaves nothing of the list but the box's size. Each list is the app's
// own component with invented names (replay-lists.test-helpers.ts), recorded both as the page opens and when
// it is added later, as a sheet or a search result is. The same list without its mark is the positive control.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

import type { Page } from "@playwright/test";

import { MASK_CLASS } from "../lib/analytics/sanitise";
import { SERVER_ENV } from "./env";
import { expect, test } from "./fixtures/test";

const RECORDER = createRequire(import.meta.url).resolve("posthog-js/dist/posthog-recorder");
/** Each list, and how many marked elements it has: "Who to thank" also has its search results. */
const LISTS = { home: 1, progress: 1, pick: 2, add: 1, quiet: 1 };

interface Rendered {
  /** The share button's label, which replay keeps. */
  share: string;
  /** Each list's HTML, and its names with the words that say why they are in it. */
  lists: Record<string, { html: string; hidden: string[] }>;
}
let rendered: Rendered;
test.beforeAll(() => {
  const out = execFileSync(
    "pnpm",
    ["exec", "tsx", "app/(private)/_ui/replay-lists.test-helpers.ts"],
    { env: { ...process.env, ...SERVER_ENV }, encoding: "utf8" },
  );
  rendered = JSON.parse(out) as Rendered;
});

interface Recorded {
  /** Every recorded text node. */
  texts: string[];
  /** Each recorded ph-no-capture element: how many children it has, and its height. */
  boxes: { children: number; height: string }[];
}

/**
 * What the recorder records of `html` inside the layout's mask: there when it starts, or added after. The
 * options are those of lib/analytics/posthog.ts that decide text and blocking; blockClass is posthog-js's
 * default, which the app doesn't change.
 */
async function record(page: Page, html: string, added: boolean): Promise<Recorded> {
  await page.goto("about:blank");
  await page.addScriptTag({ path: RECORDER });
  return page.evaluate(
    async ({ html, added, mask }) => {
      interface Node {
        type: number;
        textContent?: string;
        attributes?: Record<string, string>;
        childNodes?: Node[];
      }
      interface Event {
        type: number;
        data: { node?: Node; source?: number; adds?: { node: Node }[] };
      }
      type Recorder = (options: Record<string, unknown>) => () => void;
      const { record } = (
        window as unknown as { __PosthogExtensions__: { rrweb: { record: Recorder } } }
      ).__PosthogExtensions__.rrweb;
      document.body.innerHTML = `<div class="${mask}"></div>`;
      const root = document.querySelector(`.${mask}`) as HTMLElement;
      if (!added) root.innerHTML = html;
      const events: Event[] = [];
      const stop = record({
        emit: (event: Event) => events.push(event),
        blockClass: "ph-no-capture",
        maskTextClass: mask,
        maskTextSelector: `.${mask}`,
        maskAllInputs: true,
      });
      if (added) root.innerHTML = html;
      // The recorder sends a change to the page on the next frame.
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      stop();
      const texts: string[] = [];
      const boxes: Recorded["boxes"] = [];
      const walk = (node: Node) => {
        if (node.type === 3) texts.push(node.textContent ?? "");
        if (node.attributes?.class?.split(" ").includes("ph-no-capture"))
          boxes.push({
            children: node.childNodes?.length ?? 0,
            height: node.attributes.rr_height ?? "",
          });
        node.childNodes?.forEach(walk);
      };
      for (const { type, data } of events) {
        // 2: the full snapshot; 3 with source 0: a change to the page.
        if (type === 2 && data.node) walk(data.node);
        if (type === 3 && data.source === 0) data.adds?.forEach((a) => walk(a.node));
      }
      return { texts, boxes };
    },
    { html, added, mask: MASK_CLASS },
  );
}

/** A recorded text starts with these words' stars (one for each character that isn't a space). */
const shows = (recorded: Recorded, words: string) =>
  recorded.texts.some((text) => text.trimStart().startsWith(words.replace(/\S/g, "*")));

for (const [name, boxes] of Object.entries(LISTS))
  for (const added of [false, true])
    test(`replay keeps the ${name} list out, ${added ? "added later" : "on the page at the start"}`, async ({
      page,
    }) => {
      const { html, hidden } = rendered.lists[name] as Rendered["lists"][string];
      // Without its mark, the list's stars are all there, so this test can see them.
      const control = await record(page, html.replaceAll("ph-no-capture", ""), added);
      for (const words of hidden) expect(shows(control, words), words).toBe(true);

      const kept = await record(page, html, added);
      for (const words of hidden) expect(shows(kept, words), words).toBe(false);
      expect(kept.boxes).toHaveLength(boxes);
      for (const box of kept.boxes) expect(box.children).toBe(0);
      expect(kept.boxes[0]?.height).toMatch(/^[\d.]+px$/);
      // The button to share, outside the list, is still recorded.
      if (html.includes(rendered.share)) expect(shows(kept, rendered.share)).toBe(true);
    });
