// One member of the alliance page's member list as a StatTable row (plan Phase 5c): might, kills and level,
// each with its change between the two rosters, and the member's role, status and old name. On D173's figures
// (issue 929) the kills change is the member's known gain (`killsGained`).
import { ROLE_TONE, RoleMark } from "@/lib/brand/components/RoleMark";
import { rankDelta } from "@/lib/compute";
import { type Dictionary } from "@/lib/copy";
import { fill } from "@/lib/words";

import { change, killsUnknownAt, type MemberView, type SortKey } from "./member-views";
import { STATUS } from "./MemberShow";
import { PlayerAvatar } from "./Pictures";
import type { StatMetric, StatRow } from "./StatTable";

type Field = "power" | "kills" | "lv";

/** `compared`: both rosters exist. Without it (the After has not run) there are no changes to show.
 * `sort`: the list's order, for the note on a kills change the ± Kills order counts from 0. `soFar`: the
 * latest reading stands in for an End that has not run; it has no level, so a level is the Start's. */
type Mode = { canDelta: boolean; compared: boolean; sort: SortKey; soFar?: boolean };

/** "Start unknown" or "End unknown" after a `—` kills change; "· counted as 0" while ± Kills orders the
 * list, which counts the unknown figure as 0 (D15 amendment, #692). */
function unknownKills(m: MemberView, mode: Mode, copy: Dictionary): Pick<StatMetric, "unknown"> {
  const side = killsUnknownAt(m, mode.canDelta);
  const gained = m.killsGained;
  if (!side) return gained?.status === "not_newer" ? { unknown: copy.members.notNewer } : {};
  const end = mode.soFar ? copy.members.latestUnknown : copy.members.endUnknown;
  const text = side === "start" ? copy.members.startUnknown : end;
  // With several windows, or on D173's figures, no unknown counts as 0 (D15, amendment of 2026-11-28).
  const asZero = mode.sort === "killsDelta" && m.gap === undefined && !gained;
  return { unknown: asZero ? `${text} · ${copy.members.countedAsZero}` : text };
}

/** D173's ± Kills (`killsGained`): no percent, since the gain counts members, not the stored total, and a
 * member who changed alliance is marked. */
function gainedKills(m: MemberView, copy: Dictionary): Partial<StatMetric> {
  const gained = m.killsGained;
  if (!gained) return {};
  return {
    base: null,
    ...(gained.status === "switched" &&
      gained.gain !== null && { note: copy.ledger.killsSwitched }),
  };
}

/** No change to show: one roster, or a level so far. */
const isStill = (field: Field, mode: Mode) =>
  !mode.compared || (mode.soFar === true && field === "lv");

function metric(m: MemberView, label: string, field: Field, mode: Mode): StatMetric {
  const now = m.after ?? m.before;
  const still = isStill(field, mode);
  const from = m.before && m.after && mode.canDelta && !still ? { from: m.before[field] } : {};
  return {
    label,
    value: now?.[field] ?? null,
    ...from,
    delta: change(m, field, mode.canDelta),
    ...(still ? { noChange: true } : {}),
    base: field === "lv" ? null : (m.before?.[field] ?? null),
  };
}

export function toRow(m: MemberView, mode: Mode, copy: Dictionary): StatRow {
  const n = m.rank.after ?? m.rank.before;
  return {
    key: String(m.uid),
    href: `/players/${m.uid}`,
    rank: mode.compared
      ? { n, move: mode.canDelta ? rankDelta(m.rank.before, m.rank.after) : null }
      : { n },
    lead: m.role ? (
      <>
        <bdi>{m.name}</bdi> <RoleMark role={m.role} />
        <span className="sr-only">
          {" "}
          {m.role.kind === "officer" ? m.role.title : copy.leadership.leader}
        </span>
      </>
    ) : (
      m.name
    ),
    ...(m.role ? { tint: ROLE_TONE[m.role.kind].tint } : {}),
    icon: <PlayerAvatar uid={m.uid} photo={m} />,
    sub: (
      <>
        {m.status && (
          <span className={`font-medium ${STATUS[m.status].tone}`}>
            <span aria-hidden="true">{STATUS[m.status].sign} </span>
            {copy.members[m.status]}
          </span>
        )}
        {m.status && m.wasName && " · "}
        {m.wasName && fill(copy.ledger.was, { name: m.wasName })}
      </>
    ),
    metrics: [
      metric(m, copy.ledger.might, "power", mode),
      {
        ...metric(m, copy.ledger.kills, "kills", mode),
        ...unknownKills(m, mode, copy),
        ...gainedKills(m, copy),
      },
      metric(m, copy.ledger.level, "lv", mode),
    ],
  };
}
