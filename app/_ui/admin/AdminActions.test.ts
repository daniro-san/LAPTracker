import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

const { AdminActions, askAgain } = await import("./AdminActions");

const render = (running: { phase: string; event: string; startedText: string }[]) =>
  renderToStaticMarkup(
    createElement(AdminActions, {
      beforeAtText: "Sat 10:00",
      current: {
        id: null,
        name: "Saturday Event 2026-11-07",
        title: "Saturday Event",
        stateText: "Sat 12:00 · in 3 days · Before not taken, After not taken",
        rowFromText: "Fri 10:00",
      },
      manual: null,
      daily: null,
      running,
    }),
  );

describe("AdminActions while a run is in progress", () => {
  it("says what runs and turns every seal and the round button off", () => {
    const html = render([
      { phase: "Before snapshot", event: "Manual round", startedText: "Thu 19:14" },
    ]);

    expect(html).toContain("A run is in progress");
    expect(html).toContain("Before snapshot, Manual round. Started Thu 19:14.");
    const buttons = html.match(/<button[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(4); // Before, After, Rehearse, Start a manual round
    expect(buttons.every((b) => b.includes(' disabled=""'))).toBe(true);
  });

  it("leaves them on when nothing runs", () => {
    const html = render([]);

    expect(html).not.toContain("A run is in progress");
    expect((html.match(/<button[^>]* disabled=""/g) ?? []).length).toBe(0);
  });
});

describe("the question a refused press asks before it deletes anything", () => {
  it.each([
    {
      body: { code: "snapshot_complete" },
      deletes: ["everything saved in it is deleted: every alliance and its members"],
      advice: "Accept only if this data is wrong and you can lose it.",
      yes: { force: true, stale: false },
      no: null,
    },
    {
      body: { code: "snapshot_stale", stale_count: 3 },
      deletes: [
        "3 alliances in this snapshot are stale.",
        "their saved data is deleted, members included",
        "So is the data of alliances that failed",
        "Fresh alliances are kept",
        "About 4 API calls",
      ],
      advice:
        "Stale and failed data can't be used to work out changes. Accept only if you can lose the stale numbers and there is time for the new read to finish. For a Start, it must finish before the event begins.",
      yes: { force: false, stale: true },
      no: "stop",
    },
  ])("$body.code: says what is deleted and when to accept", async (c) => {
    const asked: string[] = [];
    const answer = (yes: boolean) => askAgain(c.body, async (text) => (asked.push(text), yes));
    expect(await answer(true)).toEqual(c.yes);
    expect(await answer(false)).toEqual(c.no);
    expect(asked).toHaveLength(2);
    for (const text of [
      ...c.deletes,
      "it may not be possible to recover",
      "a later try may be refused or too late",
      c.advice,
    ])
      expect(asked[0]).toContain(text);
  });
});
