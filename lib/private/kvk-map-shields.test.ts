// The KvK map's times and shields (D163 amendment 2026-11-28f): a reading's time is the alliance's own, also
// when its run was late or resumed, and shields show only on a reading surely from before the war, from the
// newest map scan at or before it, in the workspace's own window. Against a real Postgres (PGlite). Invented
// names and places only.
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { allianceSnapshots, snapshots } from "../schema";
import { shieldSettings } from "../schema-shield";
import { playerReads } from "../schema-squads";
import { kvkMapView, kvkTimeline, shieldNoteOf } from "./kvk-map";
import {
  access,
  at,
  CFG,
  db,
  ids,
  LATER,
  OURS,
  phase,
  sample,
  slot,
  started,
  THEIRS,
  timeline,
  useKvkDb,
  view,
} from "./kvk-map.test-helpers";

const DAY = "2026-11-21";

useKvkDb();

describe("a reading's time", () => {
  it("stays the alliance's own when a Start is resumed after the samples: order, baseline and shields", async () => {
    const id = await started();
    await sample(id, "10:15", [[OURS, [1, 2]]]);
    await db.insert(playerReads).values({
      unionId: OURS,
      uid: 1,
      readAt: at("09:40"),
      shielding: 1,
      shieldType: 0,
      mapUpdatedAt: at("09:30"),
    });
    // The resume moves the run's times; our row was read at 10:00 and is kept.
    await db
      .update(snapshots)
      .set({ startedAt: at("13:20"), finishedAt: at("13:21") })
      .where(eq(snapshots.phase, "before"));
    const { map } = await view(LATER, { event: id, reading: "start" });
    expect(map?.readings.map((r) => r.key)).toEqual(["start", slot("10:15")]);
    expect(map?.startAt).toEqual(at("10:00"));
    expect([map?.shields, map?.dots[0]?.shield]).toEqual([true, "on"]);
  });

  it("stays its own when an End is resumed, and the End stays last after an early or late one", async () => {
    const id = await started();
    await sample(id, "13:45", [[OURS, [1, 2]]]);
    await phase(id, "after", at("13:10"));
    await db
      .update(snapshots)
      .set({ startedAt: at("15:40"), finishedAt: at("15:41") })
      .where(eq(snapshots.phase, "after"));
    const { map } = await view(LATER);
    expect(map?.readings.map((r) => [r.key, r.readAt])).toEqual([
      ["start", at("10:00")],
      [slot("13:45"), at("13:45")],
      ["end", at("13:10")],
    ]);
    const steps = await kvkTimeline(db, access(), LATER, CFG, await timeline(id, 1));
    expect(typeof steps === "object" && steps?.steps.map((s) => s.readAt)).toEqual([
      at("10:00"),
      at("13:45"),
      at("13:10"),
    ]);
  });

  it("is the internal fallback's own too, and unknown without one or without a usable row", async () => {
    const id = await started();
    await sample(id, "10:15", [[OURS, [1]]], { source: "internal", sourceUpdatedAt: at("10:04") });
    await sample(id, "10:30", [[OURS, [1]]], { sourceUpdatedAt: null });
    await sample(id, "10:45", [[OURS, [1]]], { isFresh: false, sourceUpdatedAt: at("09:00") });
    await sample(id, "11:00", [[THEIRS, [7]]]);
    const { map } = await view(LATER);
    expect(map?.readings.map((r) => [r.usable, r.readAt])).toEqual([
      [true, at("10:00")],
      [true, at("10:04")],
      [true, null],
      [false, null],
      [false, null],
    ]);
    const note = async (time: string) => {
      const shown = await view(LATER, { event: id, reading: slot(time) });
      return [shown.map?.shields, shown.map?.shieldNote];
    };
    expect(await note("10:15")).toEqual([true, null]);
    expect(await note("10:30")).toEqual([false, "unsure"]);
    expect(await note("10:45")).toEqual([false, null]);
  });

  it("is each alliance's own in one run", async () => {
    const id = await started();
    await sample(id, "10:15", [[OURS, [1]]], { sourceUpdatedAt: at("10:05") });
    const [run] = await db
      .select({ id: snapshots.id })
      .from(snapshots)
      .where(eq(snapshots.phase, "sample"));
    await db.insert(allianceSnapshots).values({
      snapshotId: run?.id ?? 0,
      unionId: THEIRS,
      source: "v1",
      isFresh: true,
      sourceUpdatedAt: at("10:14"),
      memberUids: [7],
      memberNames: ["Invented 7"],
    });
    const theirs = { workspaceId: ids.theirs, unionId: THEIRS } as ReturnType<typeof access>;
    const asked = { event: id, reading: slot("10:15") };
    const time = async (who: ReturnType<typeof access>) =>
      (await kvkMapView(db, who, LATER, CFG, asked)).map?.readings[1]?.readAt;
    expect([await time(access()), await time(theirs)]).toEqual([at("10:05"), at("10:14")]);
  });
});

describe("the shields before the war", () => {
  const read = (
    uid: number,
    readAt: string,
    mapAt: string | null,
    o: { shielding?: number | null; unionId?: number; day?: string } = {},
  ) => ({
    unionId: o.unionId ?? OURS,
    uid,
    readAt: at(readAt, o.day ?? DAY),
    shielding: o.shielding === undefined ? 1 : o.shielding,
    shieldType: 0,
    mapUpdatedAt: mapAt === null ? null : at(mapAt),
  });
  const shieldsAt = async (id: number, reading: string) => {
    const { map } = await view(LATER, { event: id, reading });
    return [map?.shields, ...(map?.dots ?? []).map((d) => [d.shield, d.scanAt])];
  };

  it("use the newest map scan at or before the reading, not the newest read", async () => {
    const id = await started();
    await sample(id, "11:00", [[OURS, [1, 2]]]);
    await db.insert(playerReads).values([
      read(1, "10:10", "10:05", { shielding: 0 }),
      // Read later but scanned earlier: its scan is the older one.
      read(1, "10:40", "09:00"),
      // Scanned after 11:00: not for that reading.
      read(1, "11:30", "11:20"),
      read(2, "10:30", "09:30"),
    ]);
    expect(await shieldsAt(id, "start")).toEqual([true, ["on", at("09:00")], ["on", at("09:30")]]);
    expect(await shieldsAt(id, slot("11:00"))).toEqual([
      true,
      ["not_seen", at("10:05")],
      ["on", at("09:30")],
    ]);
  });

  it("say no reading without a value, a scan time, the window or the own alliance", async () => {
    const id = await started();
    await db.insert(playerReads).values([
      read(1, "09:10", null),
      read(1, "09:20", "09:15", { shielding: null }),
      // Read before Friday's night window.
      read(1, "12:00", "09:00", { day: "2026-11-20" }),
      // Read once the war had started.
      read(2, "12:00", "09:00"),
      read(2, "09:30", "09:25", { unionId: THEIRS }),
    ]);
    expect(await shieldsAt(id, "start")).toEqual([true, ["unknown", null], ["unknown", null]]);
  });

  it("go by the tracker's own time, not the slot: a late sample that crosses the war's start", async () => {
    const id = await started();
    await db
      .insert(playerReads)
      .values([
        read(1, "10:30", "09:30", { shielding: 0 }),
        read(1, "11:56", "11:50", { shielding: 1 }),
      ]);
    // Due 11:45, with data the tracker updated at 12:00: the war has started.
    await sample(id, "11:45", [[OURS, [1]]], { sourceUpdatedAt: at("12:00") });
    expect((await shieldsAt(id, slot("11:45")))[0]).toBe(false);
    // Due 11:30, with data from 11:52, all done by 11:54: the 11:50 scan is before it.
    await sample(id, "11:30", [[OURS, [1]]], { sourceUpdatedAt: at("11:52") }, at("11:54"));
    expect(await shieldsAt(id, slot("11:30"))).toEqual([true, ["on", at("11:50")]]);
  });

  it("are gone from the war's start on", async () => {
    const id = await started();
    await db.insert(playerReads).values(read(1, "10:30", "09:30"));
    await sample(id, "11:45", [[OURS, [1]]]);
    await sample(id, "12:00", [[OURS, [1]]]);
    expect(await shieldsAt(id, slot("11:45"))).toEqual([true, ["on", at("09:30")]]);
    expect(await shieldsAt(id, slot("12:00"))).toEqual([false, ["unknown", null]]);
  });

  it("count a scan exactly at the reading's time, and not one a moment later", async () => {
    const id = await started();
    const later = new Date(at("10:15").getTime() + 1);
    await sample(id, "10:15", [[OURS, [1, 2]]]);
    await db
      .insert(playerReads)
      .values([read(1, "10:40", "10:15"), { ...read(2, "10:40", "10:15"), mapUpdatedAt: later }]);
    expect(await shieldsAt(id, slot("10:15"))).toEqual([
      true,
      ["on", at("10:15")],
      ["unknown", null],
    ]);
  });

  it("use the workspace's own night window, not the default one", async () => {
    const id = await started();
    // Friday 20:40: before the default window (23:00), inside this workspace's (from 20:30).
    await db.insert(playerReads).values(read(1, "20:40", "09:00", { day: "2026-11-20" }));
    expect(await shieldsAt(id, "start")).toEqual([true, ["unknown", null], ["unknown", null]]);
    await db
      .insert(shieldSettings)
      .values({ workspaceId: ids.ours, nightMinute: 21 * 60, updatedAt: at("08:00") });
    expect((await shieldsAt(id, "start"))[1]).toEqual(["on", at("09:00")]);
  });

  it("go by the war's start in server time, also when that is not 12:00 on the clock", async () => {
    // ST is UTC-2 here: the war starts at 14:00 UTC, whatever the event's own time says.
    const id = await started(DAY, {
      eventAtUtc: at("13:00"),
      beforeAt: at("12:00"),
      afterAt: at("16:00"),
    });
    await sample(id, "13:30", [[OURS, [1]]]);
    await sample(id, "14:00", [[OURS, [1]]]);
    await db.insert(playerReads).values(read(1, "13:20", "13:10"));
    const zone = { ...CFG, zone: "Etc/GMT+2" };
    const shown = async (time: string) =>
      (await kvkMapView(db, access(), LATER, zone, { event: id, reading: slot(time) })).map;
    expect((await shown("13:30"))?.dots[0]?.scanAt).toEqual(at("13:10"));
    expect(await shown("14:00")).toMatchObject({ shields: false, shieldNote: "after" });
  });

  it("need the whole call before the war: by the run's end, or 20 minutes after the tracker's time", () => {
    const reading = (o: Partial<Parameters<typeof shieldNoteOf>[0]>) =>
      shieldNoteOf(
        {
          kind: "start",
          dueAt: at("10:00"),
          readAt: at("11:30"),
          runEndedAt: null,
          usable: true,
          version: 1,
          ...o,
        },
        at("12:00"),
      );
    expect(reading({})).toBe("shown");
    // 11:41 + 20 minutes is past the war's start, unless the run had ended before it.
    expect(reading({ readAt: at("11:40") })).toBe("unsure");
    expect(reading({ readAt: at("11:41") })).toBe("unsure");
    expect(reading({ readAt: at("11:41"), runEndedAt: at("11:59") })).toBe("shown");
    expect(reading({ readAt: at("11:41"), runEndedAt: at("12:00") })).toBe("unsure");
    // A resumed run ends late; its kept row was still called within 20 minutes.
    expect(reading({ readAt: at("10:00"), runEndedAt: at("13:21") })).toBe("shown");
    expect(reading({ readAt: at("12:00") })).toBe("after");
    expect(reading({ readAt: null })).toBe("unsure");
    expect(reading({ readAt: null, usable: false })).toBeNull();
    // A 12:00 sample is after it, however old the tracker's data.
    const late = { kind: "sample" as const, dueAt: at("12:00"), readAt: at("11:45") };
    expect(reading({ ...late, runEndedAt: at("12:00") })).toBe("after");
    expect(reading({ ...late, readAt: null, usable: false })).toBe("after");
  });
});
