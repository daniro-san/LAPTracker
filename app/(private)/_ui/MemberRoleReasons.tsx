// Alliance settings → Discord → Member role: why roles are not offered, one line per reason Discord's answer
// proves, and what to change in Discord (issue 976). Shown instead of an empty list, or under a list in a
// section the officer opens. Only roles an officer could change are named.
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import type { HiddenRoles } from "@/lib/private/discord-member-role";
import { fill } from "@/lib/words";

import { HowTo } from "./HowTo";

/** Why the list (`empty`: no role at all) leaves roles out; none when it leaves out none. */
export function reasonLines(hidden: HiddenRoles, empty: boolean, t: WorkspaceDictionary): string[] {
  const names = hidden.powerful.map((n) => `@${n}`).join(", ");
  const fixed = [
    ...(hidden.leadership ? [t["join.role.leadership"]] : []),
    ...(hidden.managed ? [t["join.role.managed"]] : []),
  ];
  // What an officer can change comes first.
  const changes = [
    ...(hidden.above ? [t["join.role.above"]] : []),
    ...(names ? [fill(t["join.role.powerful"], { names })] : []),
  ];
  if (!empty) return [...changes, ...fixed];
  if (hidden.above && !names && fixed.length === 0) return [t["join.role.empty"]];
  const create = changes.length === 0 ? [t["join.role.create"]] : [];
  return [t["join.role.none"], ...changes, ...fixed, ...create];
}

export function MemberRoleReasons(props: {
  hidden: HiddenRoles;
  empty: boolean;
  t: WorkspaceDictionary;
}) {
  const { hidden, empty, t } = props;
  // With no role to give, the first line says so; the others say why and what to do.
  const lines = reasonLines(hidden, empty, t).map((line, i) => (
    <p
      key={line}
      className={`mt-2 break-words ${empty && i === 0 ? "font-semibold text-seal" : ""}`}
    >
      {line}
    </p>
  ));
  if (lines.length === 0) return null;
  if (!empty) return <HowTo summary={t["join.role.missing"]}>{lines}</HowTo>;
  return <div role="alert">{lines}</div>;
}
