import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { buildBadges } from "./badges";

describe("scripts/badges.ts (D182)", () => {
  it("writes each badge it can fetch, skips the rest without failing, and drops a stale file", async () => {
    const root = mkdtempSync(join(tmpdir(), "badges-"));
    mkdirSync(join(root, "public/img/badge"), { recursive: true });
    writeFileSync(join(root, "public/img/badge/102.png"), "from an earlier build");
    const fetch = vi.fn<typeof globalThis.fetch>(async (url) =>
      String(url).endsWith("badge_102.png")
        ? new Response(null, { status: 503 })
        : new Response(new Uint8Array([7]), { headers: { "content-type": "image/png" } }),
    );

    const { written, skipped } = await buildBadges(root, "https://site.test/api", fetch);

    expect(skipped).toEqual([102]);
    expect(written).toEqual([101, 103, 104, 105, 106, 107, 108, 109, 110]);
    expect(fetch.mock.calls[0]?.[0]).toBe("https://site.test/static/alliance/badge_101.png");
    expect(existsSync(join(root, "public/img/badge/102.png"))).toBe(false);
    expect([...readFileSync(join(root, "public/img/badge/101.png"))]).toEqual([7]);
  });

  it("removes every earlier file and fetches nothing when the site address is unusable", async () => {
    const root = mkdtempSync(join(tmpdir(), "badges-"));
    mkdirSync(join(root, "public/img/badge"), { recursive: true });
    writeFileSync(join(root, "public/img/badge/101.png"), "from an earlier build");
    const fetch = vi.fn<typeof globalThis.fetch>();

    const { written, skipped } = await buildBadges(root, null, fetch);

    expect(written).toEqual([]);
    expect(skipped).toHaveLength(10);
    expect(fetch).not.toHaveBeenCalled();
    expect(existsSync(join(root, "public/img/badge/101.png"))).toBe(false);
  });
});
