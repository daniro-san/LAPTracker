"use client";

// The alliance page's member list while it sorts by kills over a chosen range (Kills by time, 2026-11-28):
// compact rows, `place · name · kills gained · kills at the later reading`, the place from the list's own
// order. Members missing from one of the two readings follow under "Not in both reads", with no number (with
// several event windows under "Not counted", which gives no reason: there can be others). On D173's figures
// (`data.gains`, issue 929) ± Kills high first keeps lib/kills.ts's order and places, a member who changed
// alliance is marked, and the list says who the places are among.
import Link from "next/link";

import type { Dictionary } from "@/lib/copy";
import { rangePlace } from "@/lib/kills-shown";
import { fill } from "@/lib/words";

import type { MemberRange } from "./member-range";
import { MightChange, Num } from "./Num";
import { Figures, RangeNotes } from "./RangeForm";
import { LABEL } from "./StatTable";

type Data = NonNullable<MemberRange["data"]>;

/** The rows the name search keeps, in the active order, each with its place in that order as drawn: the
 * range's competition place for ± Kills high first (on D173's figures lib/kills.ts's order and place, which
 * can be a range or none), else the row's position. */
export function rangeRows(data: Data, sort: "kills" | "killsDelta", desc: boolean, name: string) {
  const text = name.trim().toLowerCase();
  const key = sort === "kills" ? "total" : "kills";
  const sign = desc ? -1 : 1;
  const own = sort === "killsDelta" && desc;
  const rows = data.rows.filter((m) => m.name.toLowerCase().includes(text));
  if (own && data.gains) return rows.map((m) => ({ ...m, shown: rangePlace(m) }));
  return rows
    .sort(
      (a, b) =>
        sign * ((a[key] ?? -1) - (b[key] ?? -1)) || a.name.localeCompare(b.name) || a.uid - b.uid,
    )
    .map((m, i) => ({ ...m, shown: String(own ? m.place : i + 1) }));
}

/** The place column: on D173's figures it widens for a range such as `3–12`. */
const placeWidth = (data: Data) => (data.gains ? "min-w-9 whitespace-nowrap" : "w-9");

/** The members with no figure for the range, under their heading. */
function NotCounted({ unpaired, title }: { unpaired: Data["unpaired"]; title: string }) {
  return (
    <>
      <h3 className="mt-4 font-subhead text-display-sm">{title}</h3>
      <ul className="mt-1 divide-y divide-rule">
        {unpaired.map((m) => (
          <li key={m.uid} className="relative flex min-h-11 items-center justify-between gap-2">
            <Link
              prefetch={false}
              href={`/players/${m.uid}`}
              className="text-link text-link-stretch name-fit min-w-0 py-3"
            >
              {m.name}
            </Link>
            <span className="text-ink/70">—</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function RangeMembers({
  data,
  sort,
  desc,
  name,
  toLabel,
  copy,
}: {
  data: Data;
  /** The later reading's label, for the head `Total at 14:00`. */
  toLabel: string;
  sort: "kills" | "killsDelta";
  desc: boolean;
  name: string;
  copy: Dictionary;
}) {
  const c = copy.killsRange;
  const { several } = data;
  const rows = rangeRows(data, sort, desc, name);
  const text = name.trim().toLowerCase();
  const unpaired = data.unpaired.filter((m) => m.name.toLowerCase().includes(text));
  return (
    <div>
      <Figures
        items={[
          [c.total, data.total],
          [c.counted, data.gains?.counted ?? data.rows.length],
        ]}
      />
      {data.gains?.note && <p className="text-sm text-ink/70">{data.gains.note}</p>}
      <RangeNotes
        unpaired={data.unpaired.length}
        isDefault={false}
        noReason={data.gains !== undefined}
        {...{ several, copy }}
      />
      <div className={`flex gap-2 border-b border-rule pb-1 ${LABEL}`} aria-hidden="true">
        <span className="w-9 shrink-0" />
        <span className="flex-1">{copy.ledger.member}</span>
        <span className="w-20 text-right">{c.total}</span>
        <span className="w-20 text-right">{fill(c.totalAt, { time: toLabel })}</span>
      </div>
      {rows.length === 0 ? (
        <p className="flex min-h-11 items-center text-ink/70">—</p>
      ) : (
        <ol className="divide-y divide-rule">
          {rows.map((m) => (
            <li key={m.uid} className="relative flex min-h-11 items-center gap-2 py-1 tabular-nums">
              <span className={`${placeWidth(data)} shrink-0 ${LABEL}`}>{m.shown}</span>
              <Link
                prefetch={false}
                href={`/players/${m.uid}`}
                className="text-link text-link-stretch name-fit min-w-0 flex-1 py-3"
              >
                {m.name}
              </Link>
              {m.switched && (
                <span className="shrink-0 text-sm text-ink/70">{copy.ledger.killsSwitched}</span>
              )}
              <span className="w-20 shrink-0 text-right text-sm font-medium">
                <span className="sr-only">{c.total}: </span>
                {m.kills > 0 && "+"}
                <Num n={m.kills} />
                <MightChange n={m.might} />
              </span>
              <span className="w-20 shrink-0 text-right text-sm text-ink/70">
                <span className="sr-only">{fill(c.totalAt, { time: toLabel })}: </span>
                <Num n={m.total} />
              </span>
            </li>
          ))}
        </ol>
      )}
      {unpaired.length > 0 && (
        <NotCounted unpaired={unpaired} title={several || data.gains ? c.left : c.unpaired} />
      )}
    </div>
  );
}
