import { describe, expect, it } from "vitest";

import {
  canCompare,
  filterFromUrl,
  filterMembers,
  keepRange,
  leadership,
  memberViews,
  mightSteps,
  urlStep,
  type MemberFilter,
  type MemberView,
  withRoles,
} from "./member-views";

const member = (uid: number, name: string, before: number | null, after: number | null) =>
  ({
    uid,
    name,
    hasAvatar: false,
    frameId: null,
    wasName: null,
    status: before === null ? "joined" : after === null ? "left" : "",
    before: before === null ? null : { power: before, kills: before / 10, lv: 20 },
    after: after === null ? null : { power: after, kills: after / 10, lv: 20 },
    rank: { before: null, after: null },
    role: null,
  }) as MemberView;

describe("filterMembers", () => {
  const members = [
    member(1, "Ann", 50, 60),
    member(2, "Bob", 90, 80),
    member(3, "Cid", null, 30),
    member(4, "Dana", 70, null),
  ];
  const steps = mightSteps(members); // [30, 60, 70, 80]
  const all: MemberFilter = {
    sort: "might",
    desc: true,
    name: "",
    show: "",
    lo: 0,
    hi: steps.length - 1,
  };
  const names = (f: Partial<MemberFilter>, canDelta = true) =>
    filterMembers(members, { ...all, ...f }, steps, canDelta).map((m) => m.name);

  it("keeps members inside the might range, with the range ends on the roster's own values", () => {
    expect(steps).toEqual([30, 60, 70, 80]);
    expect(names({ lo: 1, hi: 2 })).toEqual(["Dana", "Ann"]);
  });

  it("sorts by change with members without one last, flips on desc, and searches names", () => {
    expect(names({ sort: "mightDelta" })).toEqual(["Ann", "Bob", "Cid", "Dana"]);
    expect(names({ sort: "name", desc: false, name: "a" })).toEqual(["Ann", "Dana"]);
  });
});

describe("filterFromUrl", () => {
  const usable = { canDelta: true, compared: true };
  // One stayed, two joined, one left.
  const roster: Pick<MemberView, "status">[] = [
    { status: "" },
    { status: "joined" },
    { status: "joined" },
    { status: "left" },
  ];
  const url = (q: { show?: string; sort?: string }, mode = usable, members = roster) =>
    filterFromUrl(q, mode, members);

  it("opens Joined or Left from the URL only when both sides are usable, never against a stale side or one roster", () => {
    expect(url({ show: "left" }).show).toBe("left");
    expect(url({ show: "left" }, { canDelta: false, compared: true }).show).toBe("");
    expect(url({ show: "joined" }, { canDelta: true, compared: false }).show).toBe("");
    expect(url({ show: "renamed" }).show).toBe("");
  });

  it("ignores Joined or Left from the URL when nobody joined or left, so the list never opens empty", () => {
    expect(url({ show: "left" }, usable, [{ status: "" }, { status: "joined" }]).show).toBe("");
    expect(url({ show: "joined" }, usable, [{ status: "" }]).show).toBe("");
  });

  it("sorts as the URL says, highest first, but not by a change the list cannot show", () => {
    expect(url({ sort: "killsDelta" })).toEqual({ show: "", sort: "killsDelta", desc: true });
    expect(url({ sort: "killsDelta" }, { canDelta: false, compared: false }).sort).toBe("might");
    expect(url({ sort: "nonsense" }).sort).toBe("might");
  });
});

describe("keepRange", () => {
  it("keeps the might range by its values when the figures change, and an open end open", () => {
    const was = [10, 20, 30, 40];
    expect(keepRange({ lo: 1, hi: 3 }, was, [5, 12, 21, 31, 45])).toEqual({ lo: 2, hi: 4 });
    expect(keepRange({ lo: 0, hi: 2 }, was, [5, 12, 21, 30, 45])).toEqual({ lo: 0, hi: 3 });
  });

  it("never puts the lower end above the upper one when no value is left inside the range", () => {
    expect(keepRange({ lo: 1, hi: 1 }, [10, 20, 30], [5, 15, 25, 35])).toEqual({ lo: 1, hi: 1 });
  });
});

describe("urlStep", () => {
  const asked = { show: "", sort: "killsDelta" };
  const plain = { show: "", sort: "might", desc: true } as const;
  const byKills = { show: "", sort: "killsDelta", desc: true } as const;

  it("applies a link's sort once its figures are there, and leaves a list that did not change", () => {
    const seen = { asked, next: plain };
    expect(urlStep(seen, { asked, next: plain }, plain)).toBeNull();
    expect(urlStep(seen, { asked, next: byKills }, plain)).toEqual({
      kind: "follow",
      filter: { sort: "killsDelta", desc: true },
    });
  });

  it("clears Joined when nobody is in that set any more, and keeps the order", () => {
    const joined = { show: "joined", sort: "" };
    const seen = { asked: joined, next: { ...plain, show: "joined" as const } };
    expect(urlStep(seen, { asked: joined, next: plain }, seen.next)).toEqual({
      kind: "follow",
      filter: { show: "" },
    });
  });

  it("starts over for a link to another filter, not for the chips' own address", () => {
    const seen = { asked: { show: "", sort: "" }, next: plain };
    expect(urlStep(seen, { asked, next: byKills }, plain)?.kind).toBe("start");
    expect(urlStep(seen, { asked, next: byKills }, byKills)?.kind).toBe("none");
  });
});

describe("memberViews", () => {
  const row = (uid: number, name: string, power: number) => ({
    uid,
    name,
    power,
    kills: 1,
    lv: 20,
    hasAvatar: false,
    frameId: null,
  });
  const before = [row(1, "Ann", 50), row(2, "Bob", 90), row(4, "Dana", 70)];

  it("shows the Before roster as the current roster, with no joined or left, while there is no After", () => {
    const views = memberViews(before, []);
    expect(views.map((m) => m.status)).toEqual(["", "", ""]);
    expect(views.map((m) => m.rank.before)).toEqual([3, 1, 2]);
    expect(canCompare(before, [])).toBe(false);
  });

  it("still marks joined and left when both rosters exist", () => {
    const views = memberViews(before, [row(1, "Ann", 60), row(3, "Cid", 30)]);
    expect(Object.fromEntries(views.map((m) => [m.name, m.status]))).toEqual({
      Ann: "",
      Cid: "joined",
      Bob: "left",
      Dana: "left",
    });
  });
});

describe("leadership", () => {
  const row = (uid: number, power: number) => ({
    uid,
    name: `M${uid}`,
    hasAvatar: false,
    frameId: null,
    power,
    kills: 1,
    lv: 1,
  });
  const before = [row(1, 90), row(2, 80), row(3, 70), row(4, 60)];
  const after = [row(1, 95), row(2, 85), row(3, 75)];
  const plain = memberViews(before, after);
  const marked = withRoles(
    plain,
    new Map([
      [1, { kind: "officer" as const, title: "Recruiter" }],
      [4, { kind: "officer" as const, title: "Diplomat" }],
    ]),
    new Map([
      [2, { kind: "leader" as const }],
      [3, { kind: "officer" as const, title: "Overseer" }],
    ]),
  );

  it("lists the leader first, then the officers by might, and keeps a leaver's last known role and Left status", () => {
    expect(leadership(marked).map((m) => [m.uid, m.status])).toEqual([
      [2, ""],
      [3, ""],
      [4, "left"],
    ]);
  });

  it("leaves the member order, count and ranks as they were and unmarks someone demoted since the Before", () => {
    expect(marked.map((m) => [m.uid, m.rank, m.status])).toEqual(
      plain.map((m) => [m.uid, m.rank, m.status]),
    );
    expect(marked.find((m) => m.uid === 1)?.role).toBeNull();
  });

  it("is empty when no member has a role", () => {
    expect(leadership(plain)).toEqual([]);
  });
});
