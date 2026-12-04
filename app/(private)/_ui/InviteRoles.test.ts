// Invite step 4 (issue 1087): a server with no roles opens straight on "Create them here", under the line that
// says so, with the default names and "Give me the leadership role" set; a server with roles keeps the pick
// lists and the fold closed. Invented tag and roles.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { textOf } from "@/lib/html.test-helpers";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import { errorText, type Note } from "./invite-client";
import { InviteRoles, type RoleView } from "./InviteRoles";

const t = WORKSPACE_DICTIONARIES.en;
const html = (roles: RoleView[], reloadNote: Note = null) =>
  renderToStaticMarkup(
    createElement(InviteRoles, {
      t,
      tag: "TST",
      roles,
      setRoles: () => {},
      reload: { load: async () => {}, busy: false, note: reloadNote },
      rolesInstallUrl: "https://discord.test/allow",
    }),
  );

describe("InviteRoles (issue 1087)", () => {
  it("with no roles, the line that says so, then Create them here open with the defaults set", () => {
    const page = html([]);
    const [before = "", fold = ""] = page.split("<details");
    expect(textOf(before)).toContain(t["invite.roles.none"]);
    expect(fold).toMatch(/^[^>]* open/);
    expect(fold).toContain('value="[TST] Leadership"');
    expect(fold).toContain('value="[TST] Members"');
    expect(fold).toMatch(/<input[^>]*checked/);
    expect(page).not.toContain(t["invite.roles.leaders"]);
  });

  it("with roles, the pick lists, and Create them here closed", () => {
    const page = html([{ id: "1", name: "R5", color: 0 }]);
    expect(textOf(page)).toContain(t["invite.roles.leaders"]);
    expect(page).not.toContain(t["invite.roles.none"]);
    expect(page.split("<details")[1]).not.toMatch(/^[^>]* open/);
  });

  it("a refused Reload the roles says why in step 4 (issue 1232)", () => {
    const refusal = errorText(t, "rate_limited");
    const page = textOf(html([], { ok: false, text: refusal }));
    expect(page).toContain(refusal);
    expect(page.indexOf(refusal)).toBeGreaterThan(page.indexOf(t["invite.roles.reload"]));
  });
});
