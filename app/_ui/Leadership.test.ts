import { prerender } from "react-dom/static";
import { describe, expect, it, vi } from "vitest";

import { en } from "@/lib/copy";

import { Leadership } from "./Leadership";
import { memberViews, withRoles } from "./member-views";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ "accept-language": "en" }),
}));

describe("Leadership on the event alliance page", () => {
  it("is folded under its title (issue 901), the cards inside", async () => {
    const row = { uid: 1, name: "M1", hasAvatar: false, frameId: null, power: 9, kills: 1, lv: 1 };
    const views = withRoles(
      memberViews([row], [row]),
      new Map(),
      new Map([[1, { kind: "leader" as const }]]),
    );
    const { prelude } = await prerender(await Leadership({ members: views }));
    const html = await new Response(prelude).text();
    expect(html).toMatch(
      /^<details class="[^"]*"><summary[^>]*><h2 id="leadership"[^>]*>Leadership<\/h2>/,
    );
    expect(html).not.toMatch(/<details[^>]* open/);
    expect(html).toContain('href="/players/1"');
    expect(html).toContain(en.leadership.leader);
  });
});
