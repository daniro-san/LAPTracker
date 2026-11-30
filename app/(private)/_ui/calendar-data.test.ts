// The caravan's roles line (issue 1059): its seats, then "Standby: A, B" by public name only.
import { describe, expect, it } from "vitest";

import type { EntryRow, OccurrenceRow, Placed } from "@/lib/private/calendar-model";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import { agendaItem } from "./calendar-data";

const entry = { id: 1, kind: "caravan", day: "2026-11-16", minute: 960, edits: {} } as EntryRow;
const row = {
  coachUid: 101,
  coachName: "Ana",
  secondKind: "vip",
  secondUid: 102,
  secondName: "Bea",
  standby: [
    { uid: 103, name: "Cy" },
    { uid: 104, name: "Dee" },
  ],
  edits: {},
} as unknown as OccurrenceRow;
const placed: Placed = {
  entry,
  week: "2026-11-16",
  day: "2026-11-16",
  minute: 960,
  moved: false,
  row,
};
const ctx = {
  t: WORKSPACE_DICTIONARIES.en,
  language: "en" as const,
  zone: "Etc/GMT+2",
  endRead: "16:15",
};

describe("the caravan's roles line", () => {
  it("lists the standby after the seats, names only", () => {
    expect(agendaItem(placed, ctx).roles).toBe(
      "Coachman: ⁨Ana⁩ · VIP: ⁨Bea⁩ · Standby: ⁨Cy⁩, ⁨Dee⁩",
    );
  });
});
