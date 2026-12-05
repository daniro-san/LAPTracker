// The war room's tables (issue 1029, D187), apart from lib/schema.ts for its size; drizzle.config.ts lists
// this file too. A room belongs to a pact of alliances on the server, not to one workspace: its rows name
// alliances (`union_id`), so a tracked alliance with no desk yet can be invited, and its officers accept once
// they have one (D130). No person, member, place or centre is stored here.
// - `war_rooms`: one row per room, with the request id that started it (D100); `changed_at` is its last
//   change (an alliance accepting, leaving or being removed; later an area or a city pick), and the daily
//   job deletes the room 30 days after it.
// - `war_room_alliances`: each alliance invited to or in the room, who invited it and when. Leaving,
//   declining or being removed deletes the row; there is no "left" state kept.
// - `war_room_votes`: a vote to remove an accepted alliance, one row per voting alliance. A vote ends 7 days
//   after `opened_at`; a ballot goes with its voter's or its target's row (the two foreign keys).
// - `war_room_city_picks` (PR 3, D187 decision 6): a city an accepted alliance plans to take, by the city's
//   coordinate in `CITIES`. Always "planned", never "held". A pick goes with its alliance's row (the foreign
//   key), so leaving, being removed or a deleted workspace takes the alliance's picks out of the room.
import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  smallint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

const tstz = (name: string) => timestamp(name, { withTimezone: true });
const big = (name: string) => bigint(name, { mode: "number" });

export const warRooms = pgTable(
  "war_rooms",
  {
    id: serial("id").primaryKey(),
    /** The start form's request id (D100): a repeated start makes one room. */
    requestId: text("request_id").notNull().unique(),
    createdAt: tstz("created_at").notNull(),
    changedAt: tstz("changed_at").notNull(),
  },
  (t) => [index("war_rooms_changed_at_idx").on(t.changedAt)],
);

export const WAR_ROOM_STATES = ["invited", "accepted"] as const;
export type WarRoomState = (typeof WAR_ROOM_STATES)[number];

export const warRoomAlliances = pgTable(
  "war_room_alliances",
  {
    roomId: integer("room_id")
      .notNull()
      .references(() => warRooms.id, { onDelete: "cascade" }),
    unionId: big("union_id").notNull(),
    state: text("state", { enum: WAR_ROOM_STATES }).notNull(),
    /** The alliance that invited it; null for the alliance that started the room. */
    invitedBy: big("invited_by"),
    invitedAt: tstz("invited_at").notNull(),
    acceptedAt: tstz("accepted_at"),
  },
  (t) => [
    primaryKey({ columns: [t.roomId, t.unionId] }),
    index("war_room_alliances_union_idx").on(t.unionId),
    check("war_room_alliances_state_check", sql`${t.state} in ('invited', 'accepted')`),
  ],
);

export const warRoomVotes = pgTable(
  "war_room_votes",
  {
    roomId: integer("room_id").notNull(),
    /** The alliance voted out. */
    targetUnionId: big("target_union_id").notNull(),
    /** The voting alliance. */
    unionId: big("union_id").notNull(),
    /** When this vote on the target was opened: the same on every ballot of it. */
    openedAt: tstz("opened_at").notNull(),
    castAt: tstz("cast_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.roomId, t.targetUnionId, t.unionId] }),
    index("war_room_votes_union_idx").on(t.unionId),
    foreignKey({
      name: "war_room_votes_target_fk",
      columns: [t.roomId, t.targetUnionId],
      foreignColumns: [warRoomAlliances.roomId, warRoomAlliances.unionId],
    }).onDelete("cascade"),
    foreignKey({
      name: "war_room_votes_voter_fk",
      columns: [t.roomId, t.unionId],
      foreignColumns: [warRoomAlliances.roomId, warRoomAlliances.unionId],
    }).onDelete("cascade"),
    check("war_room_votes_not_self_check", sql`${t.targetUnionId} <> ${t.unionId}`),
  ],
);

export const warRoomCityPicks = pgTable(
  "war_room_city_picks",
  {
    roomId: integer("room_id").notNull(),
    /** The alliance that plans to take the city. */
    unionId: big("union_id").notNull(),
    /** The city's coordinate on the 1–1000 grid, as in `CITIES` (config/kvk-cities.ts). */
    /** Named `city_x`/`city_y` in the database: a column named `x` or `y` never leaves in a download. */
    x: smallint("city_x").notNull(),
    y: smallint("city_y").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.roomId, t.unionId, t.x, t.y] }),
    index("war_room_city_picks_union_idx").on(t.unionId),
    foreignKey({
      name: "war_room_city_picks_alliance_fk",
      columns: [t.roomId, t.unionId],
      foreignColumns: [warRoomAlliances.roomId, warRoomAlliances.unionId],
    }).onDelete("cascade"),
  ],
);
