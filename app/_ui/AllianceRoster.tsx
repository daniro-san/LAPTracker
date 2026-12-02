"use client";

// The public alliance page's member list (issues 822, 904): the first FIRST members, then "Show all"; the sort
// control the event's Members list uses (SortChips), by rank (the read's order: R5 first, then might), might,
// one of the three public per-member figures (D76 amendment 2026-11-28) or name; a member's known figures as
// neutral chips and their might in a labelled column. All data is already in the page; nothing is fetched.
import { useState } from "react";

import { RoleMark } from "@/lib/brand/components/RoleMark";
import { TextLink } from "@/lib/brand/components/TextLink";
import type { Dictionary } from "@/lib/copy";
import type { AlliancePageMember } from "@/lib/queries/alliance-page";

import { useCopy } from "./LocaleProvider";
import { Num } from "./Num";
import { ShowFirst } from "./ShowFirst";
import { SortChips, type SortOption } from "./SortChips";
import { LABEL } from "./StatTable";

const MUTED = "text-ink/70";

/** How many members show before "Show all". */
export const FIRST = 20;

/** A figure's value per member; null: not sent. */
const FIGURES = {
  might: (m: AlliancePageMember) => m.power,
  quest: (m: AlliancePageMember) => m.active,
  coins: (m: AlliancePageMember) => m.dailyHonor,
  tech: (m: AlliancePageMember) => m.dailyTech,
};

export type RosterSort = "rank" | keyof typeof FIGURES | "name";

const sortsOf = (copy: Dictionary): SortOption<RosterSort>[] => {
  const p = copy.alliancePage;
  return [
    { key: "rank", label: copy.ledger.rank },
    { key: "might", label: copy.ledger.might },
    { key: "quest", label: p.active },
    { key: "coins", label: p.coins },
    { key: "tech", label: p.tech },
    { key: "name", label: copy.members.byName, up: true },
  ];
};

/**
 * The roster in `sort`'s order. `roster` comes by rank (R5 first, then might), so rank is that order, or its
 * reverse. A figure's unknown value is never 0: those members go last either way, in rank order.
 */
export function rosterOrder(
  roster: readonly AlliancePageMember[],
  sort: RosterSort,
  desc: boolean,
): AlliancePageMember[] {
  if (sort === "rank") return desc ? [...roster] : [...roster].reverse();
  const sign = desc ? -1 : 1;
  if (sort === "name") return [...roster].sort((a, b) => sign * a.name.localeCompare(b.name));
  return [...roster].sort((a, b) => {
    const [x, y] = [FIGURES[sort](a), FIGURES[sort](b)];
    if (x === null || y === null) return (x === null ? 1 : 0) - (y === null ? 1 : 0);
    return sign * (x - y);
  });
}

function Chip({ label, n }: { label: string; n: number | null }) {
  if (n === null) return null;
  return (
    <li className="rounded-full border border-rule px-2 tabular-nums">
      <span className={MUTED}>{label}</span> <Num n={n} />
    </li>
  );
}

function MemberRow({ m, copy }: { m: AlliancePageMember; copy: Dictionary }) {
  const p = copy.alliancePage;
  return (
    <li className="relative flex items-start justify-between gap-3 px-3 py-2">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2">
          {m.rank !== null && <span className={`text-sm tabular-nums ${MUTED}`}>R{m.rank}</span>}
          {m.role && (
            <span className={`inline-flex items-center gap-1 text-sm ${MUTED}`}>
              <RoleMark role={m.role} />
              {m.role.kind === "officer" ? m.role.title : copy.leadership.leader}
            </span>
          )}
          <TextLink
            stretch
            href={`/players/${m.uid}`}
            className="inline-flex min-h-11 min-w-0 items-center break-words font-medium"
          >
            <bdi>{m.name}</bdi>
          </TextLink>
        </p>
        <ul className="flex flex-wrap gap-2 text-sm">
          <Chip label={p.active} n={m.active} />
          <Chip label={p.coins} n={m.dailyHonor} />
          <Chip label={p.tech} n={m.dailyTech} />
        </ul>
      </div>
      <span className="shrink-0 pt-2 text-lg font-medium tabular-nums">
        <Num n={m.power} />
      </span>
    </li>
  );
}

export function AllianceRoster({ roster }: { roster: readonly AlliancePageMember[] }) {
  const copy = useCopy();
  const [{ sort, desc }, setOrder] = useState<{ sort: RosterSort; desc: boolean }>({
    sort: "rank",
    desc: true,
  });
  return (
    <>
      <div className="mb-2">
        <SortChips
          sorts={sortsOf(copy)}
          sort={sort}
          desc={desc}
          onSort={(s, d) => setOrder({ sort: s, desc: d })}
        />
      </div>
      <p className="flex justify-between px-3 pb-1">
        <span className={LABEL}>{copy.ledger.member}</span>
        <span className={LABEL}>{copy.ledger.might}</span>
      </p>
      <ShowFirst top={FIRST} className="drawn-card divide-y divide-rule">
        {rosterOrder(roster, sort, desc).map((m) => (
          <MemberRow key={m.uid} m={m} copy={copy} />
        ))}
      </ShowFirst>
    </>
  );
}
