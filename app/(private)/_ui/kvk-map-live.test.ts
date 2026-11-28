// The open KvK map's own requests (kvk-map-live.ts): a check that changes nothing, a new reading while the
// newest is followed or another one is open, a check that fails, and a timeline answer that comes late.
import { describe, expect, it, vi } from "vitest";

import type { CardModel, ListModel } from "./kvk-map-card-data";
import { askTimeline, checked, waitFor, type AskPart } from "./kvk-map-live";

const list = (o: Partial<ListModel> = {}) =>
  ({ signature: "a", follows: true, waitMs: 1, ...o }) as ListModel;
const card = (o: Partial<ListModel> = {}, based = "old") => ({ based, list: list(o) }) as CardModel;

function asking(answers: { list: ListModel | null; card?: CardModel | null }) {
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
    const next = card({ signature: "b" }, "new");
    const { asked, ask } = asking({ list: list({ signature: "b" }), card: next });
    expect(await checked(card(), ask)).toBe(next);
    expect(asked).toEqual(["list", "card"]);
  });

  it("replaces only the list while another reading is open", async () => {
    const other = { follows: false };
    const { asked, ask } = asking({ list: list({ ...other, signature: "b" }) });
    expect(await checked(card(other), ask)).toEqual(card({ ...other, signature: "b" }));
    expect(asked).toEqual(["list"]);
  });

  it("changes nothing when it fails, and waits longer before the next one", async () => {
    expect(await checked(card(), asking({ list: null }).ask)).toBeNull();
    const half = asking({ list: list({ signature: "b" }), card: null });
    expect(await checked(card(), half.ask)).toBeNull();
    expect([waitFor(1, false), waitFor(1, true), waitFor(900_000, true)]).toEqual([
      15_000, 60_000, 900_000,
    ]);
  });
});

describe("a member's timeline", () => {
  const rows = (place: string) => [["Start 10:00", place, "—", "—"]];
  const flush = () => new Promise((done) => setTimeout(done, 0));

  it("is never replaced by an older question's answer, also when that one comes last", async () => {
    const answers: ((r: Response) => void)[] = [];
    // A server that answers whatever was asked, also after the question was dropped.
    const send = vi.fn(() => new Promise<Response>((answer) => answers.push(answer)));
    const done = vi.fn();
    const ask = (uid: number) => askTimeline({ url: "/x", event: 1, uid }, done, send);
    const drop = ask(1);
    drop();
    ask(2);
    answers[1]?.(Response.json({ rows: rows("new") }));
    await flush();
    answers[0]?.(Response.json({ rows: rows("old") }));
    await flush();
    expect(done.mock.calls).toEqual([[rows("new")]]);
  });

  it("hands over nothing when it was refused or did not come", async () => {
    const done = vi.fn();
    const question = { url: "/x", event: 1, uid: 1 };
    askTimeline(question, done, () => Promise.resolve(new Response(null, { status: 429 })));
    askTimeline(question, done, () => Promise.reject(new Error("offline")));
    await flush();
    expect(done.mock.calls).toEqual([[null], [null]]);
  });
});
