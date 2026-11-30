// The open KvK map's own requests (kvk-map-live.ts): a check that changes nothing, any reading stored,
// changed or gone, whichever one is open, when the page says the same reading's map was updated, the
// wait after a check that failed, a hidden tab, and a timeline answer that comes late or is for other data.
// The whole way through the route is in its own test.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WORKSPACE_DICTIONARIES, WORKSPACE_LANGUAGES } from "@/lib/private/dictionary";

import type { CardModel, ListModel } from "./kvk-map-card-data";
import { askTimeline, checked, noticeOf, waitFor, whenDue, type AskPart } from "./kvk-map-live";

const list = (o: Partial<ListModel> = {}) =>
  ({ states: ["e", "1"], found: true, waitMs: 1, ...o }) as ListModel;
const card = (o: Partial<ListModel> = {}, based = "old") =>
  ({ kind: "map", based, list: list(o) }) as CardModel;

function asking(answers: { list: ListModel | "gone" | null; card?: CardModel | null }) {
  const asked: string[] = [];
  const ask = ((part: "list" | "card") => {
    asked.push(part);
    return Promise.resolve(answers[part] ?? null);
  }) as AskPart;
  return { asked, ask };
}

describe("a check for a new reading", () => {
  it("asks for the list only when nothing changed, and takes its next wait", async () => {
    const { asked, ask } = asking({ list: list({ waitMs: 9 }) });
    expect(await checked(card(), ask)).toEqual(card({ waitMs: 9 }));
    expect(asked).toEqual(["list"]);
  });

  it("asks for the map when a reading was stored and the newest is followed", async () => {
    const states = ["e", "1", "2"];
    const next = card({ states }, "new");
    const { asked, ask } = asking({ list: list({ states }), card: next });
    expect(await checked(card(), ask)).toBe(next);
    expect(asked).toEqual(["list", "card"]);
  });

  it("asks for the map when a later reading was stored and another one is open", async () => {
    const other = { states: ["e", "1", "2"] };
    const next = card(other, "new");
    const { asked, ask } = asking({ list: list(other), card: next });
    expect(await checked(card(), ask)).toBe(next);
    expect(asked).toEqual(["list", "card"]);
  });

  it("asks for the map when the KvK or any reading it was made from changed, also an older one open", async () => {
    const before = { states: ["e", "1", "2"] };
    for (const states of [
      ["e ended", "1", "2"],
      ["e", "1 changed", "2"],
      ["e", "1", "2 changed"],
      ["e", "1", "between", "2"],
      ["e", "1"],
    ]) {
      const next = card({ ...before, states }, "new");
      const { asked, ask } = asking({ list: list({ ...before, states }), card: next });
      expect(await checked(card(before), ask)).toBe(next);
      expect(asked).toEqual(["list", "card"]);
    }
  });

  it("shows no map once its reading or every reading is gone, and asks for it when it is back", async () => {
    const open = { ...card(), labels: {} } as CardModel;
    const away = asking({ list: list({ found: false }) });
    const missing = await checked(open, away.ask);
    expect([missing?.kind, missing?.list.found, away.asked]).toEqual(["missing", false, ["list"]]);
    expect(missing).not.toHaveProperty("based");
    const none = await checked(open, asking({ list: "gone" }).ask);
    expect([none?.kind, none?.list.readings]).toEqual(["missing", { options: [], chosen: -1 }]);
    for (const gone of [missing, none]) {
      if (!gone) throw new Error("no model");
      const back = asking({ list: list(), card: open });
      expect(await checked(gone, back.ask)).toBe(open);
    }
  });

  it("changes nothing when it fails", async () => {
    expect(await checked(card(), asking({ list: null }).ask)).toBeNull();
    for (const states of [["b"], ["e", "1", "2"]]) {
      const half = asking({ list: list({ states }), card: null });
      expect(await checked(card(), half.ask)).toBeNull();
      expect(half.asked).toEqual(["list", "card"]);
    }
  });

  it("is tried again 60 s after a failure, then after twice as long each time, up to 15 minutes", () => {
    expect([waitFor(1, 0), waitFor(900_000, 0)]).toEqual([15_000, 900_000]);
    for (const usual of [1, 900_000, 3_600_000])
      expect([1, 2, 3, 4, 5, 6, 99].map((failed) => waitFor(usual, failed))).toEqual([
        60_000, 120_000, 240_000, 480_000, 900_000, 900_000, 900_000,
      ]);
  });
});

describe("what the page says after a check", () => {
  /** The open reading's map: it is the newest unless a later one is stored; `others` are drawn or not. */
  const shown = (o: { later?: number; others?: boolean; reading?: string } = {}) =>
    ({
      kind: "map",
      list: { readings: { chosen: 1, options: Array(2 + (o.later ?? 0)).fill({}) } },
      scene: { reading: o.reading ?? "1 10:15", clusters: o.others ? [{}] : [] },
    }) as unknown as CardModel;

  it("is only that the data changed, whatever changed: a reading added or removed, a re-run, the End", () => {
    for (const [before, after] of [
      [shown({ later: 1 }), shown({ later: 2 })],
      [shown({ later: 2 }), shown({ later: 1 })],
      [shown({ later: 1 }), shown({ later: 1 })],
      [shown({ others: true }), shown({ others: true })],
    ] as const)
      expect(noticeOf(before, after, null)).toBe("changed");
    for (const language of WORKSPACE_LANGUAGES)
      expect(WORKSPACE_DICTIONARIES[language]["insights.map.changed"]).not.toMatch(
        /updated|new reading|atualiza|nova leitura|novas leituras|mis à jour|nouveau/i,
      );
  });

  it("says the reading is no longer the newest only when it was and is not", () => {
    const before = shown({ others: true });
    expect(noticeOf(before, shown({ later: 1 }), null)).toBe("notNewest");
    // Still the newest: they are gone for another reason, which is not known here.
    expect(noticeOf(before, shown(), null)).toBe("othersGone");
    // A later reading went again, so the open one is the newest, and they are still not drawn.
    expect(noticeOf(shown({ later: 1 }), shown(), "notNewest")).toBe("othersGone");
    // It was the newest, but no other alliance was drawn: none went.
    expect(noticeOf(shown(), shown({ later: 1 }), null)).toBe("changed");
  });

  it("keeps saying the other alliances are gone until they are shown or another reading is opened", () => {
    const later = shown({ later: 1 });
    expect(noticeOf(later, shown({ later: 2 }), "notNewest")).toBe("notNewest");
    expect(noticeOf(shown(), shown(), "othersGone")).toBe("othersGone");
    expect(noticeOf(shown(), later, "othersGone")).toBe("othersGone");
    expect(noticeOf(later, shown({ others: true }), "notNewest")).toBe("changed");
    expect(noticeOf(later, shown({ reading: "1 10:30" }), "notNewest")).toBeNull();
  });

  it("stays after a check with nothing new, and goes with no map", () => {
    const open = shown();
    expect(noticeOf(open, { ...open }, null)).toBeNull();
    expect(noticeOf(open, { ...open }, "notNewest")).toBe("notNewest");
    const gone = { kind: "missing" } as Parameters<typeof noticeOf>[1];
    expect(noticeOf(open, gone, "changed")).toBeNull();
    expect(noticeOf(gone, open, "changed")).toBeNull();
  });
});

describe("a check that is due", () => {
  const tab = Object.assign(new EventTarget(), { hidden: false });
  const show = (shown: boolean) => {
    tab.hidden = !shown;
    tab.dispatchEvent(new Event("visibilitychange"));
  };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("document", tab);
    tab.hidden = false;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("starts once, however often the tab is switched while it runs", () => {
    const run = vi.fn();
    const stop = whenDue(1_000, run);
    vi.advanceTimersByTime(1_000);
    for (const shown of [false, true, false, true]) {
      show(shown);
      vi.advanceTimersByTime(5_000);
    }
    expect(run).toHaveBeenCalledTimes(1);
    stop();
  });

  it("waits in a hidden tab, and starts when the tab is seen again", () => {
    const run = vi.fn();
    const stop = whenDue(1_000, run);
    show(false);
    vi.advanceTimersByTime(5_000);
    expect(run).not.toHaveBeenCalled();
    show(true);
    vi.advanceTimersByTime(0);
    expect(run).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe("a member's timeline", () => {
  const rows = (place: string) => ({
    rows: [["Start 10:00", "—", "—"]],
    places: [[place, "Alliance reading, Start 10:00 ST", "Server not known"]],
  });
  const flush = () => new Promise((done) => setTimeout(done, 0));

  it("is never replaced by an older question's answer, also when that one comes last", async () => {
    const answers: ((r: Response) => void)[] = [];
    // A server that answers whatever was asked, also after the question was dropped.
    const send = vi.fn(() => new Promise<Response>((answer) => answers.push(answer)));
    const done = vi.fn();
    const ask = (uid: number) =>
      askTimeline({ url: "/x", event: 1, version: "v" }, uid, done, send);
    const drop = ask(1);
    drop();
    ask(2);
    answers[1]?.(Response.json(rows("new")));
    await flush();
    answers[0]?.(Response.json(rows("old")));
    await flush();
    expect(done.mock.calls).toEqual([[rows("new")]]);
  });

  it("hands over nothing when it was refused or did not come", async () => {
    const done = vi.fn();
    const about = { url: "/x", event: 1, version: "v" };
    const answer = (status: number) => () => Promise.resolve(new Response(null, { status }));
    askTimeline(about, 1, done, answer(429));
    askTimeline(about, 1, done, () => Promise.reject(new Error("offline")));
    await flush();
    expect(done.mock.calls).toEqual([[null], [null]]);
    askTimeline(about, 1, done, answer(409));
    await flush();
    expect(done.mock.calls[2]).toEqual(["changed"]);
  });
});
