// A KvK plan's suggested teams (issue 1053), pure: 2 to 4 people of close top squads per lead, usually in
// game at the KvK's hour, nobody in two teams; members with no squad reading are "not grouped yet"; leads
// come from the rally role in any desk language. Names and figures are invented.
import { describe, expect, it } from "vitest";

import {
  BAND,
  notGrouped,
  oneTeamEach,
  proposedLeads,
  suggestTeams,
  type TeamMember,
} from "./kvk-teams";

const M = 1_000_000;
const member = (uid: number, squad: number | null, more: Partial<TeamMember> = {}): TeamMember => ({
  uid,
  name: `Member ${uid}`,
  away: false,
  squad,
  usual: true,
  ...more,
});
const lead = (uid: number) => ({ lead: uid, uids: [] });

describe("suggested teams (issue 1053)", () => {
  it("gives each lead 2 to 4 people whose top squads sit within the band of each other, nobody twice", () => {
    const members = [
      member(1, 90 * M),
      member(2, 40 * M),
      ...[60, 58, 55, 52, 30, 29, 27, 25].map((p, i) => member(10 + i, p * M)),
    ];
    const teams = suggestTeams(members, [lead(1), lead(2)]);
    expect([...teams.values()]).toEqual([
      [10, 11, 12, 13],
      [14, 15, 16, 17],
    ]);
    const power = new Map(members.map((m) => [m.uid, m.squad as number]));
    for (const uids of teams.values()) {
      const p = uids.map((u) => power.get(u) as number);
      expect(Math.min(...p)).toBeGreaterThanOrEqual(Math.max(...p) * BAND);
    }
    expect(oneTeamEach([...teams].map(([l, uids]) => ({ lead: l, uids })))).toBe(true);
  });

  it("leaves out members away, in a team, outside their usual hours or with no squad; usual hours not known never do", () => {
    const members = [
      member(1, 90 * M),
      member(10, 50 * M, { away: true }),
      member(11, 50 * M, { usual: false }),
      member(12, null),
      member(13, 50 * M),
      member(14, 49 * M, { usual: null }),
      member(15, 48 * M),
      member(16, 47 * M),
    ];
    const kept = { lead: 20, uids: [16] };
    expect(suggestTeams(members, [lead(1), kept]).get(1)).toEqual([13, 14, 15]);
  });

  it("suggests nobody when no two free people are close enough", () => {
    const members = [member(1, 90 * M), member(10, 60 * M), member(11, 20 * M)];
    expect(suggestTeams(members, [lead(1)]).has(1)).toBe(false);
  });

  it("lists members with no squad reading as not grouped yet, in name order, unless away or in a team", () => {
    const members = [
      member(3, null, { name: "Wren" }),
      member(4, null, { name: "Aster" }),
      member(5, null, { name: "Moss", away: true }),
      member(6, null, { name: "Bramble" }),
      member(7, 10 * M, { name: "Quill" }),
    ];
    const names = notGrouped(members, [{ lead: 6, uids: [] }]).map((m) => m.name);
    expect(names).toEqual(["Aster", "Wren"]);
  });

  it("proposes the rally role's people as leads, whatever desk language named the role", () => {
    const roles = [
      { name: " líder de rally ", uids: [3, 4] },
      { name: "Garrison", uids: [5] },
      { name: "Rally lead", uids: [4, 6] },
    ];
    expect(proposedLeads(roles, ["Rally lead", "Líder de rally"])).toEqual([3, 4, 6]);
  });

  it("refuses a person in two teams, as a lead or a reinforcer", () => {
    expect(
      oneTeamEach([
        { lead: 1, uids: [2, 3] },
        { lead: 4, uids: [5] },
      ]),
    ).toBe(true);
    expect(
      oneTeamEach([
        { lead: 1, uids: [2] },
        { lead: 4, uids: [2] },
      ]),
    ).toBe(false);
    expect(
      oneTeamEach([
        { lead: 1, uids: [2] },
        { lead: 2, uids: [] },
      ]),
    ).toBe(false);
  });
});
