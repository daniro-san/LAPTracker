import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CONNECTED_CHECK_MS,
  POLL_MAX_MS,
  POLL_MS,
  pollWait,
  REFRESH_SPREAD_MS,
  startLivePoll,
  type LivePollOptions,
} from "./live-poll";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A page rendered with reading "a"; `answer` is what the next polls get. */
function page(options: Partial<LivePollOptions> = {}) {
  const state = { answer: "a" as string | null, hidden: false, connected: true };
  const newest = vi.fn(async () => state.answer);
  const refresh = vi.fn();
  const poll = startLivePoll({
    reading: "a",
    refreshInMs: null,
    pollInMs: 0,
    newest,
    refresh,
    hidden: () => state.hidden,
    connected: () => state.connected,
    random: () => 0.5,
    ...options,
  });
  return { state, newest, refresh, poll, wait: (ms: number) => vi.advanceTimersByTimeAsync(ms) };
}

describe("startLivePoll", () => {
  it("refreshes once, within about a minute, when the newest reading is another one", async () => {
    expect(POLL_MS + REFRESH_SPREAD_MS).toBeLessThanOrEqual(60_000);
    const p = page();
    const turn = POLL_MS + REFRESH_SPREAD_MS / 2;
    await p.wait(turn * 2);
    expect([p.newest.mock.calls.length, p.refresh.mock.calls.length]).toEqual([2, 0]);
    p.state.answer = "b";
    await p.wait(turn - 1);
    expect(p.newest).toHaveBeenCalledTimes(2); // the random wait is before the question
    await p.wait(1);
    expect([p.newest.mock.calls.length, p.refresh.mock.calls.length]).toEqual([3, 1]);
  });

  it("spreads the tabs' refreshes over the random wait, those of a slot's time too", async () => {
    const at: number[] = [];
    const t0 = Date.now();
    for (const r of [0.25, 0.5, 1])
      page({ refreshInMs: 1000, random: () => r, refresh: () => void at.push(Date.now() - t0) });
    await vi.advanceTimersByTimeAsync(1000 + REFRESH_SPREAD_MS);
    expect(at).toEqual([0.25, 0.5, 1].map((r) => 1000 + r * REFRESH_SPREAD_MS));
  });

  it("refreshes a page whose figures came from different readings on the first answer", async () => {
    const p = page({ reading: null });
    await p.wait(POLL_MS + REFRESH_SPREAD_MS);
    expect(p.refresh).toHaveBeenCalledTimes(1);
  });

  it("waits longer after each failed poll, up to a limit, and as usual after an answer", async () => {
    expect([0, 1, 2, 10].map((n) => pollWait(n))).toEqual([
      POLL_MS,
      POLL_MS * 2,
      POLL_MS * 4,
      POLL_MAX_MS,
    ]);
    const p = page({ random: () => 0 });
    p.state.answer = null;
    await p.wait(POLL_MS);
    await p.wait(POLL_MS * 2 - 1);
    expect(p.newest).toHaveBeenCalledTimes(1);
    p.state.answer = "a";
    await p.wait(1);
    expect(p.newest).toHaveBeenCalledTimes(2);
    await p.wait(POLL_MS);
    expect(p.newest).toHaveBeenCalledTimes(3);
  });

  it("refreshes once when a hidden tab is shown again, though its words are old and a reading is new", async () => {
    const p = page({ refreshInMs: 60_000 });
    p.state.hidden = true;
    p.poll.shown();
    p.state.answer = "b";
    await p.wait(10 * 60_000);
    expect([p.newest.mock.calls.length, p.refresh.mock.calls.length]).toEqual([0, 0]);
    p.state.hidden = false;
    p.poll.shown();
    p.poll.shown();
    await p.wait(REFRESH_SPREAD_MS);
    expect(p.refresh).toHaveBeenCalledTimes(1);
  });

  it("refreshes once when shown again with no random wait at all", async () => {
    const p = page({ refreshInMs: 60_000, random: () => 0 });
    p.state.hidden = true;
    p.poll.shown();
    p.state.answer = "b";
    await p.wait(10 * 60_000);
    p.state.hidden = false;
    p.poll.shown();
    await p.wait(REFRESH_SPREAD_MS);
    expect(p.refresh).toHaveBeenCalledTimes(1);
  });

  it("keeps a refresh whose answer came while the tab was hidden for when it is shown again", async () => {
    const p = page({ refreshInMs: 1000, random: () => 0 });
    p.newest.mockImplementationOnce(async () => {
      p.state.hidden = true;
      return "a";
    });
    await p.wait(1000);
    p.state.hidden = true;
    p.poll.shown();
    await p.wait(60_000);
    expect(p.refresh).not.toHaveBeenCalled();
    p.state.hidden = false;
    p.poll.shown();
    await p.wait(REFRESH_SPREAD_MS);
    expect(p.refresh).toHaveBeenCalledTimes(1);
  });

  it("asks at once when shown again with nothing else due, but not inside a failure's wait", async () => {
    const p = page({ random: () => 0 });
    p.state.hidden = true;
    p.poll.shown();
    await p.wait(1000);
    p.state.hidden = false;
    p.poll.shown();
    await p.wait(0);
    expect(p.newest).toHaveBeenCalledTimes(1);
    p.state.answer = null;
    await p.wait(POLL_MS);
    p.poll.shown();
    await p.wait(POLL_MS);
    expect(p.newest).toHaveBeenCalledTimes(2);
  });

  it("does not ask between two windows until the time it is given, shown again or not", async () => {
    const hours = 11 * 60 * 60_000;
    const p = page({ pollInMs: hours });
    await p.wait(hours / 2);
    p.poll.shown();
    await p.wait(hours / 2);
    expect(p.newest).not.toHaveBeenCalled();
    await p.wait(POLL_MS + REFRESH_SPREAD_MS);
    expect(p.newest).toHaveBeenCalledTimes(1);
  });

  it("never refreshes without an answer: offline at a slot's time it keeps the page and waits longer", async () => {
    const p = page({ refreshInMs: 1000 });
    p.state.answer = null;
    await p.wait(1000 + REFRESH_SPREAD_MS);
    expect([p.newest.mock.calls.length, p.refresh.mock.calls.length]).toEqual([1, 0]);
    // No loop: an hour offline is a poll every 5 minutes, about.
    await p.wait(60 * 60_000);
    expect(p.newest.mock.calls.length).toBeLessThan(16);
    expect(p.refresh).not.toHaveBeenCalled();
  });

  it("says when its answers stop and come back, and makes the refresh it owes when they do", async () => {
    const stale = vi.fn();
    const p = page({ refreshInMs: 1000, stale, random: () => 0 });
    p.state.answer = null;
    p.state.connected = false;
    await p.wait(1000);
    expect(stale.mock.calls).toEqual([[true]]);
    p.state.answer = "a";
    p.state.connected = true;
    await p.wait(CONNECTED_CHECK_MS);
    expect(stale.mock.calls).toEqual([[true], [false]]);
    expect(p.refresh).toHaveBeenCalledTimes(1);
  });

  it("asks once when the connection is back, not once per event", async () => {
    const p = page({ random: () => 0 });
    p.state.answer = null;
    p.state.connected = false;
    await p.wait(POLL_MS);
    p.state.connected = true;
    await p.wait(CONNECTED_CHECK_MS * 5);
    expect(p.newest).toHaveBeenCalledTimes(2);
  });

  it("only waits longer when the connection looks fine and the server does not answer", async () => {
    const p = page({ random: () => 0 });
    p.state.answer = null;
    await p.wait(POLL_MS);
    await p.wait(POLL_MS * 2 - 1);
    expect(p.newest).toHaveBeenCalledTimes(1);
  });

  it("asks as often as it is told, and not past the time it is given, though no answer comes", async () => {
    const [every, stop] = [5 * 60_000, 60 * 60_000];
    const p = page({ everyMs: every, refreshInMs: stop, stopInMs: stop, random: () => 0 });
    await p.wait(every * 3);
    expect(p.newest).toHaveBeenCalledTimes(3);
    p.state.answer = null;
    p.state.connected = false;
    await p.wait(stop);
    const asked = p.newest.mock.calls.length;
    await p.wait(24 * 60 * 60_000);
    expect(p.newest).toHaveBeenCalledTimes(asked);
    // Its words are old: a tab shown again, or a connection that is back, still asks once.
    p.state.answer = "a";
    p.state.connected = true;
    await p.wait(CONNECTED_CHECK_MS);
    expect([p.newest.mock.calls.length, p.refresh.mock.calls.length]).toEqual([asked + 1, 1]);
  });

  it("does nothing after stop, with an answer on its way", async () => {
    const p = page({ refreshInMs: 1000, random: () => 0 });
    p.newest.mockImplementationOnce(async () => {
      p.poll.stop();
      return "b";
    });
    await p.wait(POLL_MS * 3);
    expect([p.newest.mock.calls.length, p.refresh.mock.calls.length]).toEqual([1, 0]);
  });
});
