// A kills result (D173) as the shared cache keeps it (D143): the same facts, without the members' repeated
// field names, alliance ids and equal values. Only lib/queries/kills.ts uses it, so every caller gets a whole
// `KillsResult`. Pure; `unpackKills(packKills(result))` is `result`.
import type { GainStatus, KillsMember, KillsResult, Place } from "./kills";

const STATUSES = [
  "counted",
  "switched",
  "not_read",
  "only_earlier",
  "only_later",
  "two_lists",
  "unknown",
  "fell",
  "not_newer",
  "never",
] as const satisfies readonly GainStatus[];

/** One alliance as its index, else a list of them. */
type Indexes = number | number[];
/** A single place as one number. */
type PackedPlace = number | Place | null;

type PackedMember = [
  uid: number,
  name: string,
  status: number,
  from: Indexes,
  to: Indexes,
  /** The gain (which is also `most`) when it is known, else `most`. */
  value: number | null,
  place: PackedPlace,
  /** The might change (issue 920); left out when the result has none. */
  might?: number | null,
];

/** Everything else of the result, and whatever the reader adds to it, stays as it is. */
export type Packed<T extends KillsResult> = Omit<T, "members"> & { members: PackedMember[] };

const isKnown = (status: GainStatus) => status === "counted" || status === "switched";

export function packKills<T extends KillsResult>(result: T): Packed<T> {
  const index = new Map(result.alliances.map((a, i) => [a.unionId, i]));
  const indexes = (ids: readonly number[]): Indexes => {
    const own = ids.map((id) => index.get(id) ?? -1);
    return own.length === 1 ? (own[0] as number) : own;
  };
  const members = result.members.map(
    ({ uid, name, status, from, to, most, place, might }): PackedMember => {
      const packed = [
        uid,
        name,
        STATUSES.indexOf(status),
        indexes(from),
        indexes(to),
        most,
        place && place[0] === place[1] ? place[0] : place,
      ] as const;
      return might === undefined ? [...packed] : [...packed, might];
    },
  );
  return { ...result, members };
}

export function unpackKills<T extends KillsResult>(packed: Packed<T>): T {
  const ids = (indexes: Indexes) =>
    (typeof indexes === "number" ? [indexes] : indexes).map(
      (i) => (packed.alliances as KillsResult["alliances"])[i]?.unionId ?? -1,
    );
  const members = packed.members.map(
    ([uid, name, code, from, to, value, place, might]): KillsMember => {
      const status = STATUSES[code] as GainStatus;
      return {
        ...(might !== undefined && { might }),
        uid,
        name,
        from: ids(from),
        to: ids(to),
        status,
        gain: isKnown(status) ? value : null,
        most: value,
        place: typeof place === "number" ? [place, place] : place,
      };
    },
  );
  return { ...packed, members } as unknown as T;
}
