"use client";

// The alliance page's member list while it sorts by kills over a chosen range (Kills by time, 2026-11-28):
// compact rows, `place · name · kills gained · kills at the later reading`, the place from the list's own
// order. Members missing from one of the two readings follow under "Not in both reads", with no number.
import Link from "next/link";

import type { Dictionary } from "@/lib/copy";

import type { MemberRange } from "./KillsByTime";
import { Num } from "./Num";
import { LABEL } from "./StatTable";

type Data = NonNullable<MemberRange["data"]>;

/** The rows the name search keeps, in the active order, each with its place in that order: the range's
 * competition place for ± Kills high first, else the row's position. */
export function rangeRows(data: Data, sort: "kills" | "killsDelta", desc: boolean, name: string) {
  const text = name.trim().toLowerCase();
  const key = sort === "kills" ? "total" : "kills";
  const sign = desc ? -1 : 1;
  return data.rows
    .filter((m) => m.name.toLowerCase().includes(text))
    .sort((a, b) => sign * (a[key] - b[key]) || a.uid - b.uid)
    .map((m, i) => ({ ...m, place: sort === "killsDelta" && desc ? m.place : i + 1 }));
}

function Figures({ data, copy }: { data: Data; copy: Dictionary }) {
  const c = copy.killsRange;
  const items = [
    [c.total, data.total],
    [c.counted, data.rows.length],
  ] as const;
  return (
    <dl className="mb-2 flex flex-wrap gap-x-6 gap-y-1">
      {items.map(([label, n]) => (
        <div key={label}>
          <dt className={LABEL}>{label}</dt>
          <dd className="text-xl font-medium tabular-nums">
            <Num n={n} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function RangeMembers({
  data,
  sort,
  desc,
  name,
  copy,
}: {
  data: Data;
  sort: "kills" | "killsDelta";
  desc: boolean;
  name: string;
  copy: Dictionary;
}) {
  const c = copy.killsRange;
  const rows = rangeRows(data, sort, desc, name);
  const text = name.trim().toLowerCase();
  const unpaired = data.unpaired.filter((m) => m.name.toLowerCase().includes(text));
  return (
    <div>
      <Figures data={data} copy={copy} />
      <div className={`flex gap-2 border-b border-rule pb-1 ${LABEL}`} aria-hidden="true">
        <span className="w-9 shrink-0" />
        <span className="flex-1">{copy.ledger.member}</span>
        <span className="w-20 text-right">{c.total}</span>
        <span className="w-16 text-right">{copy.ledger.kills}</span>
      </div>
      {rows.length === 0 ? (
        <p className="flex min-h-11 items-center text-ink/70">—</p>
      ) : (
        <ol className="divide-y divide-rule">
          {rows.map((m) => (
            <li key={m.uid} className="flex min-h-11 items-center gap-2 py-1 tabular-nums">
              <span className={`w-9 shrink-0 ${LABEL}`}>{m.place}</span>
              <Link href={`/players/${m.uid}`} className="text-link name-fit min-w-0 flex-1">
                {m.name}
              </Link>
              <span className="w-20 shrink-0 text-right text-sm font-medium">
                <span className="sr-only">{c.total}: </span>
                {m.kills > 0 && "+"}
                <Num n={m.kills} />
              </span>
              <span className="w-16 shrink-0 text-right text-sm text-ink/70">
                <span className="sr-only">{copy.ledger.kills}: </span>
                <Num n={m.total} />
              </span>
            </li>
          ))}
        </ol>
      )}
      {unpaired.length > 0 && (
        <>
          <h3 className="mt-4 font-subhead text-display-sm">{c.unpaired}</h3>
          <ul className="mt-1 divide-y divide-rule">
            {unpaired.map((m) => (
              <li key={m.uid} className="flex min-h-11 items-center justify-between gap-2">
                <Link href={`/players/${m.uid}`} className="text-link name-fit min-w-0">
                  {m.name}
                </Link>
                <span className="text-ink/70">—</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
