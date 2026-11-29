import { describe, expect, it } from "vitest";

import { draftState, readsNote } from "./kvk-tags";

describe("the form's tags beside the saved ones (issue 991)", () => {
  const none = { server: 324, tags: [] };
  const saved = { server: 324, tags: ["AAA", "BBB"] };

  it("tells nothing saved, saved as shown, and changed but not saved apart", () => {
    expect(draftState(none, { server: "324", tags: [] })).toBe("none");
    expect(draftState(saved, { server: "324", tags: ["BBB", "AAA"] })).toBe("saved");
    // The incident: suggested chips ticked after a save with no tags look saved, and are not.
    expect(draftState(none, { server: "324", tags: ["AAA", "BBB", "CCC"] })).toBe("unsaved");
    expect(draftState(saved, { server: "324", tags: ["AAA"] })).toBe("unsaved");
    expect(draftState(saved, { server: "325", tags: ["AAA", "BBB"] })).toBe("unsaved");
  });
});

describe("what the Start does with the saved tags (issue 991)", () => {
  const base = {
    server: 324 as number | null,
    tags: [] as string[],
    starts: [] as { tag: string; error: string | null }[],
    readsExist: false,
    startAt: new Date("2026-11-28T12:00:00Z"),
    startText: "10:00",
    now: new Date("2026-11-28T09:00:00Z"),
  };
  const after = new Date("2026-11-28T13:00:00Z");

  it("warns before the Start that no tags are saved, and says after it that the opponent wasn't read", () => {
    expect(readsNote(base)).toMatchObject({ tone: "fail" });
    expect(readsNote(base)?.text).toContain("will not read this opponent");
    expect(readsNote({ ...base, now: after })).toEqual({
      tone: "fail",
      text: "No tags were saved, so the opponent wasn't read for this KvK.",
    });
  });

  it("says saved tags wait for the Start, then how many it read", () => {
    const tags = ["AAA", "BBB"];
    expect(readsNote({ ...base, tags })?.text).toBe(
      "2 tags saved. The Start reads them at 10:00 ST.",
    );
    const starts = [
      { tag: "AAA", error: null },
      { tag: "BBB", error: "not found" },
    ];
    expect(readsNote({ ...base, tags, starts, readsExist: true, now: after })).toEqual({
      tone: "ok",
      text: "2 tags saved. The Start read 1 of them.",
    });
    expect(readsNote({ ...base, tags, now: after })?.tone).toBe("fail");
  });

  it("counts only the tags still saved when they changed after the Start", () => {
    const starts = [
      { tag: "AAA", error: null },
      { tag: "CCC", error: null },
    ];
    expect(
      readsNote({ ...base, tags: ["BBB"], starts, readsExist: true, now: after }),
    ).toMatchObject({ tone: "fail" });
    expect(
      readsNote({ ...base, tags: ["AAA", "BBB"], starts, readsExist: true, now: after })?.text,
    ).toBe("2 tags saved. The Start read 1 of them.");
  });

  it("says nothing with no server saved", () => {
    expect(readsNote({ ...base, server: null })).toBeNull();
  });
});
