import { describe, expect, it } from "vitest";

import { clockIn, dayIn, offsetLabel, timeIn, zonedInstant } from "./calendar-time";
import {
  endsInServerDay,
  eventsAround,
  homeOpponentKvk,
  lastOccurrence,
  nextEvent,
  quotaDayRead,
  serverDay,
  serverInstant,
  serverMinuteOfDay,
  serverWeekday,
  windowFightAt,
  type ScheduleConfig,
} from "./schedule";

// Characterisation tests (issue 1213): today's outputs of the zone conversions that the schedule, the
// calendar and the time-zone picker share, pinned before they were merged into lib/zone.ts.
const SERVER = "Etc/GMT+2"; // UTC−2, no daylight saving
const iso = (t: Date | number) => new Date(t).toISOString();
const at = (day: string, hhmm: string, zone: string) =>
  iso(serverInstant(day, hhmm, { SERVER_TZ: zone }));
const label = (zone: string, t: string) => offsetLabel(zone, Date.parse(t));
const cfg: ScheduleConfig = {
  SERVER_TZ: SERVER,
  EVENT_WEEKDAY: 6,
  EVENT_TIME: "15:00",
  SNAPSHOT_BEFORE: "13:45",
  SNAPSHOT_AFTER: "16:15",
  SNAPSHOT_WINDOW_MIN: 30,
  QUOTA_CHECK_AT: "fri 20:00",
  REHEARSAL_AT: "",
  DAILY_ROSTER_AT: "23:30",
};

describe("zone conversions (issue 1213)", () => {
  it("moves the offset forward at the spring change, north and south, by the zone's own step", () => {
    expect([
      label("America/New_York", "2026-03-08T06:59:00Z"),
      label("America/New_York", "2026-03-08T07:00:00Z"),
    ]).toEqual(["UTC−5", "UTC−4"]);
    expect([
      label("Australia/Sydney", "2026-10-03T15:59:00Z"),
      label("Australia/Sydney", "2026-10-03T16:00:00Z"),
    ]).toEqual(["UTC+10", "UTC+11"]);
    expect([
      label("Australia/Lord_Howe", "2026-10-03T15:29:00Z"),
      label("Australia/Lord_Howe", "2026-10-03T15:30:00Z"),
    ]).toEqual(["UTC+10:30", "UTC+11"]);
    // D186: a skipped wall time moves forward by the gap in every zone (02:30 reads as 03:30).
    expect(at("2026-03-08", "01:59", "America/New_York")).toBe("2026-03-08T06:59:00.000Z");
    expect(at("2026-03-08", "02:30", "America/New_York")).toBe("2026-03-08T07:30:00.000Z");
    expect(at("2026-03-08", "03:00", "America/New_York")).toBe("2026-03-08T07:00:00.000Z");
    expect(at("2026-03-29", "01:30", "Europe/London")).toBe("2026-03-29T01:30:00.000Z");
    expect(at("2026-10-04", "02:30", "Australia/Sydney")).toBe("2026-10-03T16:30:00.000Z");
    expect(at("2026-10-04", "02:15", "Australia/Lord_Howe")).toBe("2026-10-03T15:45:00.000Z");
  });

  it("moves the offset back at the autumn change, and picks one instant for a repeated wall time", () => {
    expect([
      label("America/New_York", "2026-11-01T05:59:00Z"),
      label("America/New_York", "2026-11-01T06:00:00Z"),
    ]).toEqual(["UTC−4", "UTC−5"]);
    expect([
      label("Australia/Sydney", "2026-04-04T15:59:00Z"),
      label("Australia/Sydney", "2026-04-04T16:00:00Z"),
    ]).toEqual(["UTC+11", "UTC+10"]);
    // D186: a repeated wall time takes the earlier instant in every zone.
    expect(at("2026-11-01", "01:30", "America/New_York")).toBe("2026-11-01T05:30:00.000Z");
    expect(at("2026-11-01", "02:00", "America/New_York")).toBe("2026-11-01T07:00:00.000Z");
    expect(at("2026-10-25", "01:30", "Europe/London")).toBe("2026-10-25T00:30:00.000Z");
    expect(at("2026-04-05", "02:30", "Australia/Sydney")).toBe("2026-04-04T15:30:00.000Z");
    // The schedule on a server that changes: a week either side of 2026-11-01 in New York.
    const ny = {
      ...cfg,
      SERVER_TZ: "America/New_York",
      EVENT_TIME: "01:30",
      SNAPSHOT_BEFORE: "00:30",
      SNAPSHOT_AFTER: "02:30",
    };
    expect(
      eventsAround(new Date("2026-11-01T12:00:00Z"), ny).map((e) => [e.name, iso(e.eventAtUtc)]),
    ).toEqual([
      ["Saturday Event 2026-10-24", "2026-10-24T05:30:00.000Z"],
      ["Saturday Event 2026-10-31", "2026-10-31T05:30:00.000Z"],
      ["Saturday Event 2026-11-07", "2026-11-07T06:30:00.000Z"],
    ]);
    expect(iso(lastOccurrence("fri 20:00", new Date("2026-11-02T12:00:00Z"), ny))).toBe(
      "2026-10-31T00:00:00.000Z",
    );
    expect(iso(lastOccurrence("sun 01:30", new Date("2026-11-02T12:00:00Z"), ny))).toBe(
      "2026-11-01T05:30:00.000Z",
    );
  });

  it("reads the server's UTC−2 clock the whole year", () => {
    expect(label(SERVER, "2026-01-15T00:00:00Z")).toBe("UTC−2");
    expect(label(SERVER, "2026-07-15T00:00:00Z")).toBe("UTC−2");
    expect(at("2026-07-15", "12:00", SERVER)).toBe("2026-07-15T14:00:00.000Z");
    expect(quotaDayRead(new Date("2026-11-16T14:00:00Z"), cfg)).toBe("2026-11-15");
    expect(quotaDayRead(new Date("2026-11-17T01:29:00Z"), cfg)).toBe("2026-11-16");
  });

  it("handles half-hour and 45-minute zones", () => {
    const zones: [string, string, string][] = [
      ["Asia/Kolkata", "2026-06-01T00:00:00Z", "UTC+5:30"],
      ["Asia/Kathmandu", "2026-06-01T00:00:00Z", "UTC+5:45"],
      ["Australia/Eucla", "2026-06-01T00:00:00Z", "UTC+8:45"],
      ["Pacific/Chatham", "2026-01-15T00:00:00Z", "UTC+13:45"],
      ["Pacific/Chatham", "2026-06-15T00:00:00Z", "UTC+12:45"],
      ["America/St_Johns", "2026-01-15T00:00:00Z", "UTC−3:30"],
      ["America/St_Johns", "2026-07-15T00:00:00Z", "UTC−2:30"],
      ["Australia/Adelaide", "2026-01-15T00:00:00Z", "UTC+10:30"],
      ["Australia/Adelaide", "2026-07-15T00:00:00Z", "UTC+9:30"],
    ];
    expect(zones.map(([z, t]) => [z, t, label(z, t)])).toEqual(zones);
    expect(iso(zonedInstant("2026-06-01", 0, "Asia/Kolkata"))).toBe("2026-05-31T18:30:00.000Z");
    expect(iso(zonedInstant("2026-06-01", 1439, "Asia/Kathmandu"))).toBe(
      "2026-06-01T18:14:00.000Z",
    );
    expect(iso(zonedInstant("2026-07-15", 0, "America/St_Johns"))).toBe("2026-07-15T02:30:00.000Z");
    const late = zonedInstant("2026-11-16", 23 * 60 + 30, SERVER);
    expect(clockIn(late, "Asia/Kathmandu", "2026-11-16")).toEqual({ time: "07:15", shift: 1 });
    expect(clockIn(late, "America/St_Johns", "2026-11-16")).toEqual({ time: "22:00", shift: 0 });
    expect(
      clockIn(zonedInstant("2026-11-16", 30, SERVER), "Pacific/Chatham", "2026-11-16"),
    ).toEqual({ time: "16:15", shift: 0 });
  });

  it("turns the day at midnight on each clock", () => {
    const [before, after] = [new Date("2026-11-16T01:59:59Z"), new Date("2026-11-16T02:00:00Z")];
    const s = { SERVER_TZ: SERVER };
    expect(at("2026-11-16", "00:00", SERVER)).toBe("2026-11-16T02:00:00.000Z");
    expect([serverDay(before, s), serverDay(after, s)]).toEqual(["2026-11-15", "2026-11-16"]);
    expect([serverMinuteOfDay(before, s), serverMinuteOfDay(after, s)]).toEqual([1439, 0]);
    expect([serverWeekday(before, s), serverWeekday(after, s)]).toEqual([0, 1]);
    expect([
      endsInServerDay(new Date("2026-11-16T01:00:00Z"), 3_600_000, s),
      endsInServerDay(new Date("2026-11-16T01:00:00Z"), 3_600_001, s),
    ]).toEqual([true, false]);
    expect([
      dayIn("America/St_Johns", Date.parse("2026-01-15T03:29:00Z")),
      dayIn("America/St_Johns", Date.parse("2026-01-15T03:30:00Z")),
    ]).toEqual(["2026-01-14", "2026-01-15"]);
    expect(
      clockIn(zonedInstant("2026-11-16", 30, SERVER), "Pacific/Honolulu", "2026-11-16"),
    ).toEqual({ time: "16:30", shift: -1 });
  });

  it("writes a server day and time as the thefts form's own Intl formatters did (issue 1219)", () => {
    // The formatters app/(private)/w/[slug]/thefts/page.tsx built before it used dayIn and timeIn.
    const old = (zone: string) => ({
      day: new Intl.DateTimeFormat("en-CA", { timeZone: zone }),
      time: new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
        timeZone: zone,
      }),
    });
    const zones = [SERVER, "UTC", "America/New_York", "Australia/Lord_Howe", "Asia/Kathmandu"];
    // Every 37 min 13 s over 2026, seconds included: midnights, DST changes and half-hour zones.
    for (const zone of zones) {
      const f = old(zone);
      for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += 2_233_000) {
        expect([dayIn(zone, t), timeIn(zone, t)]).toEqual([f.day.format(t), f.time.format(t)]);
      }
    }
  });

  it("keeps the Origin of the Curse windows and the KvK times", () => {
    const windows = (now: string) => {
      const e = nextEvent(new Date(now), cfg);
      return [e.name, iso(e.eventAtUtc), e.windows.map((w) => [iso(w.beforeAt), iso(w.afterAt)])];
    };
    expect(windows("2026-12-04T12:00:00Z")).toEqual([
      "Origin of the Curse 2026-12-05",
      "2026-12-05T02:10:00.000Z",
      [
        ["2026-12-05T02:00:00.000Z", "2026-12-05T02:45:00.000Z"],
        ["2026-12-05T14:15:00.000Z", "2026-12-05T15:15:00.000Z"],
      ],
    ]);
    expect(windows("2026-12-11T12:00:00Z")).toEqual([
      "Saturday Event 2026-12-12",
      "2026-12-12T17:00:00.000Z",
      [["2026-12-12T15:45:00.000Z", "2026-12-12T18:15:00.000Z"]],
    ]);
    expect(windows("2027-01-01T12:00:00Z")[0]).toBe("Origin of the Curse 2027-01-02");
    expect(iso(windowFightAt(new Date("2026-12-05T02:10:00Z"), 2, cfg) ?? 0)).toBe(
      "2026-12-05T14:30:00.000Z",
    );
    expect(windowFightAt(new Date("2026-12-12T17:00:00Z"), 2, cfg)).toBeNull();
    expect(homeOpponentKvk(new Date("2026-12-11T01:59:00Z"), cfg)).toBeNull();
    expect(homeOpponentKvk(new Date("2026-12-11T02:00:00Z"), cfg)?.name).toBe(
      "Saturday Event 2026-12-12",
    );
  });
});
