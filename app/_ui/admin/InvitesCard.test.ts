// /admin's answer after Create the invite link or Approve (D184, issue 1237): a ready message carries the
// alliance, the link and its end date; after Approve the requester continues from their own request page, so
// the link waits folded behind "Show the link". Invented alliance and link.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { copy } from "@/lib/copy";
import { textOf } from "@/lib/html.test-helpers";

import { LinkBox, linkView } from "./InvitesCard";

const t = copy.admin.invites.link;
const LINK = "https://site.test/api/w/invite/7.secret";
const view = (action: string) => linkView(LINK, "11 Dec", "[TST] Testers", { action });
const html = (action: string) =>
  renderToStaticMarkup(createElement(LinkBox, { link: view(action) }));

describe("the invite link's answer box (D184)", () => {
  it("the message to send names the alliance, the link and its end date", () => {
    const { message } = view("create");
    expect(message).toContain("[TST] Testers");
    expect(message).toContain(LINK);
    expect(message).toContain("11 Dec");
  });

  it("after Approve, says they continue on their own and folds the link behind Show the link", () => {
    const page = html("approve");
    expect(textOf(page)).toContain("They see Continue when they open their request page again.");
    const [before = "", fold = ""] = page.split("<details");
    expect(before).not.toContain(LINK);
    expect(fold).not.toMatch(/^[^>]* open/);
    expect(fold).toContain(t.show);
    expect(fold).toContain(LINK);
  });

  it("after Create the invite link, shows the link at once with Copy the message", () => {
    const page = html("create");
    expect(page).not.toContain("<details");
    expect(textOf(page)).toContain(LINK);
    expect(textOf(page)).toContain(t.copyMessage);
  });
});
