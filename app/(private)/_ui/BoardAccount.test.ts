// What the members' board hands its account sheet (issue 907, D105): the sheet is a client component, so
// its props are in the page's payload. Invented names.
import { describe, expect, it } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import { boardFrame } from "./BoardAccount";

const t = WORKSPACE_DICTIONARIES.en;
const alliance = { tag: "LNK", name: "Lantern Keep", badgeId: null };
const frame = (officer: boolean) =>
  boardFrame({ slug: "lnk", officer, name: "Thimble", alliance }, "en", t);

describe("the members' board's account sheet", () => {
  it("is sent no officer row and no officer word, for a member or an officer's preview", () => {
    for (const officer of [false, true]) {
      const { props } = frame(officer).account;
      expect(props.children).toBeUndefined();
      const sent = JSON.stringify(props);
      // The words a member does need are there, so the search below reads the real payload.
      expect(sent).toContain(t["shell.signOut"]);
      for (const word of [t["settings.link"], t["profile.title"], "/settings"]) {
        expect(sent).not.toContain(word);
      }
    }
  });

  it("names the member, and no officer in a preview, whose header says it is one", () => {
    expect(frame(false)).toMatchObject({
      subtitle: "LNK",
      account: { props: { name: "Thimble" } },
    });
    expect(frame(true).subtitle).toBe("LNK · Previewing as a member");
    expect(JSON.stringify(frame(true).account.props)).not.toContain("Thimble");
  });
});
