// The members' board's way to the viewer's own page (issue 988, D142): an approved link gets a card with their
// own player's name and one link to their own page; a pending link gets the waiting line and no link; no link
// gets "Pick your player", which opens the same page's picker. No card links anywhere else or names another
// player. An officer's preview shows their own card the same way. Invented names.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { isolate } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { requireBoard } from "@/lib/private/access";
import { boardView } from "@/lib/private/board";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import { createSession } from "@/lib/private/session";
import { dailyRosters, workspaces, workspaceUsers } from "@/lib/schema";

import { BoardOwnPage } from "./BoardOwnPage";

const NOW = new Date("2026-11-22T12:00:00Z");
const OWN = "/w/ogs/board/me";

let db: Db;
let ws = 0;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  const [made] = await db
    .insert(workspaces)
    .values({
      unionId: 67111155,
      slug: "ogs",
      discordGuildId: "1",
      leaderRoleIds: ["2"],
      memberRoleIds: ["3"],
    })
    .returning({ id: workspaces.id });
  ws = made?.id ?? 0;
  await db.insert(dailyRosters).values({
    readDay: "2026-11-21",
    unionId: 67111155,
    memberCount: 2,
    isFresh: true,
    memberUids: [501, 502],
    memberNames: ["Bramble", "Fern"],
    memberPower: [1, 1],
    memberKills: [0, 0],
  });
});

/** The board's card as `name` sees it, with their link to `uid` in `state` (none without a uid). */
async function card(
  name: string,
  tier: "officer" | "member",
  link?: { uid: number; state: "approved" | "pending" },
) {
  const [user] = await db
    .insert(workspaceUsers)
    .values({
      workspaceId: ws,
      discordUserId: `id-${name}`,
      displayName: name,
      ...(link && { playerUid: link.uid, playerLink: link.state }),
    })
    .returning({ id: workspaceUsers.id });
  const { token } = await createSession(db, ws, user?.id ?? 0, NOW, null, tier);
  const access = await requireBoard(db, "ogs", { get: () => ({ value: token }) }, NOW);
  if (!access.ok) throw new Error("no board");
  const view = await boardView(db, access, "2026-11-22");
  const html = renderToStaticMarkup(
    createElement(BoardOwnPage, { slug: "ogs", own: view.own, t: WORKSPACE_DICTIONARIES.en }),
  );
  return { html, hrefs: [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]) };
}

describe("the board's way to the viewer's own page (issue 988)", () => {
  it("names a member's or an officer's own approved player and links only to their own page", async () => {
    for (const [who, tier, uid, mine, other] of [
      ["fern-discord", "member", 502, "Fern", "Bramble"],
      ["rook", "officer", 501, "Bramble", "Fern"],
    ] as const) {
      const { html, hrefs } = await card(who, tier, { uid, state: "approved" });
      expect(hrefs).toEqual([OWN]);
      expect(html).toContain(`<bdi translate="no">${mine}</bdi>`);
      expect(html).toContain("Open your page");
      expect(html).not.toContain(other);
    }
  });

  it("gives a pending link the waiting line with their own claim and only their own page's way to pick again", async () => {
    const { html, hrefs } = await card("claimant", "member", { uid: 502, state: "pending" });
    expect(hrefs).toEqual([OWN]);
    expect(html).toContain("Wrong player? Pick again");
    expect(html).not.toContain("Open your page");
    expect(html).toContain(`Waiting for an officer to confirm that you are ${isolate("Fern")}.`);
    expect(html).not.toContain("Bramble");
  });

  it("tells a member with no link how to get one, linking only to their own page's picker", async () => {
    const { html, hrefs } = await card("moss", "member");
    expect(hrefs).toEqual([OWN]);
    expect(html).toContain("Pick your player");
    for (const name of ["Bramble", "Fern"]) expect(html).not.toContain(name);
  });
});
