import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { badgeRewrite } from "./badges";

describe("badgeRewrite (D182)", () => {
  it("sends only the ids whose file the build made to the file; every other id stays on the route", () => {
    const root = mkdtempSync(join(tmpdir(), "badges-"));
    expect(badgeRewrite(root)).toBeNull();

    mkdirSync(join(root, "public/img/badge"), { recursive: true });
    for (const id of [101, 104]) writeFileSync(join(root, `public/img/badge/${id}.png`), "png");
    expect(badgeRewrite(root)).toEqual({
      source: "/img/badge/:id(101|104)",
      destination: "/img/badge/:id.png",
    });
  });
});
