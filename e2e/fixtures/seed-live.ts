// An event that is running when the suite starts (issue 931): its Start and four 15-minute readings, no End.
// A scheduled event, as every running event in production is, with seeded times. Its Start is `partial`
// (it read both alliances), so `/` keeps the last finished event: the home event needs a `complete` Start or
// End (D28). Its two alliances are its own, so no workspace counts it. Nothing ticks in the suite, so its
// readings never change.

const SLOT_MS = 15 * 60_000;

export const LIVE_EVENT = { id: 3, name: "War room drill" } as const;

/** Each member's kills at the Start and at each reading; null: the alliance was not read then. */
export const LIVE_ALLIANCES = [
  {
    unionId: 990401,
    tag: "BRK",
    name: "Brackenfold",
    uid: 990_401_001,
    member: "Tansy Brack",
    kills: [1_000_000, 1_500_000, 2_000_000, 4_000_000, 7_000_000],
  },
  {
    unionId: 990402,
    tag: "HTH",
    name: "Heathcote",
    uid: 990_402_001,
    member: "Sorrel Heath",
    kills: [1_000_000, 9_000_000, 9_500_000, 9_600_000, null],
  },
] as const;

/** The readings' instants: the Start, then the four slots up to the one the suite starts in. */
export const liveTimes = (now: Date) => {
  const last = Math.floor(now.getTime() / SLOT_MS) * SLOT_MS;
  return [4, 3, 2, 1, 0].map((n) => new Date(last - n * SLOT_MS));
};

export function liveSql(now: Date): string[] {
  const times = liveTimes(now);
  const [start, last] = [times[0] as Date, times[4] as Date];
  const ids = LIVE_ALLIANCES.map((a) => a.unionId);
  const end = new Date(last.getTime() + 16 * SLOT_MS);
  return [
    `insert into events (id, name, event_at_utc, alliance_ids, before_at, after_at, manual, visibility) values (${LIVE_EVENT.id}, '${LIVE_EVENT.name}', '${start.toISOString()}', '{${ids}}', '${start.toISOString()}', '${end.toISOString()}', false, 'standalone');`,
    ...times.flatMap((time, i) => {
      const id = 30 + i;
      const at = time.toISOString();
      const phase = i === 0 ? "before" : "sample";
      return [
        `insert into snapshots (id, event_id, phase, slot_at, started_at, finished_at, status, calls_used, duration_ms) values (${id}, ${LIVE_EVENT.id}, '${phase}', ${i === 0 ? "null" : `'${at}'`}, '${at}', '${at}', '${i === 0 ? "partial" : "complete"}', 2, 4000);`,
        ...LIVE_ALLIANCES.flatMap((a) => {
          const kills = a.kills[i];
          if (kills == null)
            return [
              `insert into alliance_snapshots (snapshot_id, union_id, source, is_fresh, error) values (${id}, ${a.unionId}, 'v1', false, 'v1 timeout');`,
            ];
          const arrays =
            i === 0
              ? "null, null, null, null"
              : `'{${a.uid}}', '{"${a.member}"}', '{30000000}', '{${kills}}'`;
          return [
            `insert into alliance_snapshots (snapshot_id, union_id, tag, name, member_count, total_power, total_kills, source, is_fresh, source_updated_at, member_uids, member_names, member_power, member_kills) values (${id}, ${a.unionId}, '${a.tag}', '${a.name}', 1, 30000000, ${kills}, 'v1', true, '${at}', ${arrays});`,
            ...(i === 0
              ? [
                  `insert into member_snapshots (alliance_snapshot_id, uid, name, power, kills, lv) values (currval('alliance_snapshots_id_seq'), ${a.uid}, '${a.member}', 30000000, ${kills}, 25);`,
                ]
              : []),
          ];
        }),
      ];
    }),
  ];
}
