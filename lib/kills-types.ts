// The types of kills gained in an event (D173, issue 929). Import them from lib/kills.ts, the one entry point.

/** The rows of one reading are from nearly the same time when their `at` differ by at most this. */
export const SAME_READ_MS = 5 * 60_000;

export interface KillsRow {
  unionId: number;
  tag: string | null;
  name: string | null;
  /** Epoch ms, `source_updated_at`. */
  at: number;
  /** The stored `total_kills`: only `splitOf` uses it. */
  totalKills: number | null;
  members: readonly { uid: number; name: string; kills: number | null }[];
}

/** A finished Before, sample or After of one window; usable rows of expected alliances only. Keys: `start`,
 * `end`, `w1-end`, `w2-start` and so on, or a sample's slot (`2026-11-28T12:00Z`). */
export interface KillsReading {
  key: string;
  window: number;
  rows: readonly KillsRow[];
}

/** One listing of a member at one reading. */
export interface KillsListing {
  reading: string;
  unionId: number;
  at: number;
  kills: number | null;
}

/**
 * Every listing, in the whole window, of each uid with a null, a fall, two values at one `at`, or more than
 * one listing in one reading. A uid that is not here has none of these.
 */
export type KillsHistory = ReadonlyMap<number, readonly KillsListing[]>;

export type GainStatus =
  | "counted"
  | "switched"
  | "not_read"
  | "only_earlier"
  | "only_later"
  | "two_lists"
  | "unknown"
  | "fell"
  | "not_newer"
  | "never";

/** The lower number first: a place's best and worst, or the earliest and latest tracker time. */
export type Place = readonly [best: number, worst: number];

export interface KillsMember {
  uid: number;
  name: string;
  /** The alliances that list them at each reading, by id. */
  from: readonly number[];
  to: readonly number[];
  status: GainStatus;
  gain: number | null;
  /** Null has no limit for not_read, two_lists, unknown, fell and not_newer; for the rest it is `gain`. */
  most: number | null;
  place: Place | null;
}

export interface NearbyGain {
  from: string;
  to: string;
  fromAt: number;
  toAt: number;
  gain: number | null;
}

/** Why an alliance's total kills changed: `gained + joinedKills − leftKills + other` is the whole change.
 * Null hides it: the members don't explain the stored totals exactly, or a uid is repeated in a list. */
export type KillsSplit = {
  gained: number;
  joined: number;
  joinedKills: number;
  left: number;
  leftKills: number;
  /** To − From of everyone in both lists who isn't counted, a null as 0 only here. */
  other: number;
} | null;

export interface KillsAlliance {
  unionId: number;
  tag: string | null;
  name: string | null;
  /** Null: not read there, or no newer data at To. */
  fromAt: number | null;
  toAt: number | null;
  gain: number | null;
  most: number | null;
  /** Members listed in this alliance at both readings. */
  counted: number;
  unresolved: number;
  never: number;
  joined: number;
  left: number;
  gainers: number;
  top5: number;
  place: Place | null;
  split: KillsSplit;
  /** Only when it was not read at one of the readings. */
  nearby: { inside: NearbyGain | null; around: NearbyGain | null } | null;
}

export interface KillsResult {
  from: string;
  to: string;
  window: number;
  /** The earliest and latest tracker times. */
  fromAt: Place | null;
  toAt: Place | null;
  comparable: boolean;
  why: "not_read" | "times" | "no_alliances" | null;
  missing: { from: readonly number[]; to: readonly number[] };
  /** In the only order there is. */
  alliances: readonly KillsAlliance[];
  /** In the only order there is. */
  members: readonly KillsMember[];
  server: { gain: number | null; alliances: number; expected: number };
  compare: { inside: readonly [string, string] | null; around: readonly [string, string] | null };
}

/** One listing of one player. `playerSteps` gets the whole window's: one outside the range shows no step,
 * but can still contradict one inside it. */
export interface PlayerPoint extends KillsListing {
  window: number;
  inRange: boolean;
}

/** A known rise between two real readings of one window, however far apart; the gap may hold readings with no
 * safe value. Show both times: it is not one interval between samples. */
export interface PlayerStep {
  window: number;
  from: string;
  to: string;
  fromAt: number;
  toAt: number;
  /** `toAt − fromAt` in whole minutes. */
  minutes: number;
  gain: number;
  /** The two readings list the player in different alliances. */
  switched: boolean;
  /** The window's largest rise: above 0, and no other rise is as large. */
  largest: boolean;
}

export interface KillsInput {
  expected: readonly number[];
  labels: ReadonlyMap<number, { tag: string | null; name: string | null }>;
  from: KillsReading;
  to: KillsReading;
  /**
   * The readings of the nearby ranges. Each has a row for every alliance read there, for its time; the members
   * used are the missing alliance's own (other alliances' listings of a repeated uid are in `history`).
   */
  nearby: readonly KillsReading[];
  /** The window's complete readings. */
  complete: readonly string[];
  history: KillsHistory;
}
