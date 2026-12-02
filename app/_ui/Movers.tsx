"use client";

// The Movers section (#70, D53): one framed card whose segmented tabs pick the lists (Might ▲, Might ▼,
// Kills ▲, Rank ▲▼). An alliance line reads `#rank move · name · change` (on D173's Kills list, its kills place
// `1–2 · name · change`), a member line `place · name ·
// change` (the place a plain numeral in the label style, so the two columns do not show the same `#`
// twice). The event page shows alliances and members side by side from 640 px, and the Rank tab the
// alliances that climbed and fell; the alliance page shows its members only, without a Rank tab. A list
// with nobody in it reads `—`, or, for D173's member Kills list, why it is empty (issue 1161).
import Link from "next/link";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { KillsMark, LookMark, MightMark, RankMark } from "@/lib/brand/components/MoverMarks";
import type { Dictionary } from "@/lib/copy";

import { useCopy } from "./LocaleProvider";
import {
  firstTab,
  MOVER_TABS,
  MOVERS_ID,
  type MoverItem,
  type MoverScope,
  type MoverTab,
} from "./mover-lists";
import { Delta, MightChange, Rank } from "./Num";
import { AllianceBadge } from "./Pictures";
import { LABEL } from "./StatTable";
import { WindowsNote } from "./WindowsNote";

function Row({ m }: { m: MoverItem }) {
  const copy = useCopy();
  return (
    <li>
      <Link href={m.href} className="tint-button flex min-h-11 items-center gap-2 py-1">
        {m.rank.move === undefined || typeof m.rank.n === "string" ? (
          // A place range such as "3–12" widens the column instead of running into the name.
          <span className={`min-w-7 shrink-0 whitespace-nowrap tabular-nums ${LABEL}`}>
            {m.rank.n ?? "—"}
          </span>
        ) : (
          <span className="w-16 shrink-0">
            <Rank n={m.rank.n} move={m.rank.move} />
          </span>
        )}
        {m.badgeId !== undefined && <AllianceBadge badgeId={m.badgeId} />}
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-2">
          <span className="min-w-0 max-w-full name-fit">
            {/* The name reads as a link (DESIGN.md `text-link`; issue 901), the whole row is the target. */}
            <span className="text-link">{m.label}</span>
            {m.tag && <span className="text-sm text-ink/70"> [{m.tag}]</span>}
            {m.at && <span className="text-sm tabular-nums text-ink/70"> · {m.at}</span>}
            {m.switched && (
              <span className="text-sm text-ink/70"> · {copy.ledger.killsSwitched}</span>
            )}
          </span>
          <span className="ml-auto text-right text-sm tabular-nums">
            <Delta delta={m.delta} base={m.base} memberMark={m.mark} />
            <MightChange n={m.might} />
          </span>
        </span>
      </Link>
    </li>
  );
}

const MARKS = { might: MightMark, kills: KillsMark, rank: RankMark };

/** `MIGHT ▲`: the word as a label, the arrow in yarn or seal, the direction's word read out. With
 * `mark`, the tab's drawing leads; below 640 px the word takes its own line under the drawing and arrow
 * (issue 900, D54 amendment), beside them from 640 px. */
function Head({
  word,
  up,
  copy,
  mark,
}: {
  word: string;
  up: boolean | null;
  copy: Dictionary;
  mark?: keyof typeof MARKS;
}) {
  const arrows = up === null ? [true, false] : [up];
  const Mark = mark && MARKS[mark];
  return (
    <>
      {Mark && <Mark className="size-5 shrink-0 text-ink/80" />}
      <span
        className={`${LABEL} ${Mark ? "order-last basis-full sm:order-none sm:basis-auto" : ""}`}
      >
        {word}
      </span>
      {arrows.map((a) => (
        <span key={String(a)}>
          <span aria-hidden="true" className={a ? "text-yarn" : "text-seal"}>
            {a ? "▲" : "▼"}
          </span>
          <span className="sr-only">{a ? copy.legend.up : copy.legend.down}</span>
        </span>
      ))}
    </>
  );
}

/** One list of the active tab, under its scope's title or, on the Rank tab, under `RANK ▲` / `RANK ▼`. */
function MoverList({
  title,
  up,
  items,
  note,
  empty,
  copy,
}: {
  title: string | null;
  up: boolean | null;
  items: MoverItem[];
  /** A line under the list (`MoverScope.notes`). */
  note: string | undefined;
  /** Said in place of `—` when the list is empty (`MoverScope.killsWhy`). */
  empty: string | undefined;
  copy: Dictionary;
}) {
  return (
    <div>
      {up !== null ? (
        <h3 className="mt-1 flex items-baseline gap-1">
          <Head word={copy.ledger.rank} up={up} copy={copy} />
        </h3>
      ) : (
        title && <h3 className="mt-1 font-subhead text-display-sm">{title}</h3>
      )}
      {items.length === 0 ? (
        <p className="flex min-h-11 items-center text-ink/70">{empty ?? "—"}</p>
      ) : (
        <ol className="divide-y divide-rule">
          {items.map((m) => (
            <Row key={m.key} m={m} />
          ))}
        </ol>
      )}
      {note && <p className="py-1 text-sm text-ink/70">{note}</p>}
    </div>
  );
}

/** The tab a key moves to from tab `i` of `n`, or null when the key is not one of the tab keys. */
export function tabAfter(key: string, i: number, n: number): number | null {
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  if (key === "ArrowRight") return (i + 1) % n;
  if (key === "ArrowLeft") return (i - 1 + n) % n;
  return null;
}

type Props = {
  scopes: MoverScope[];
  several?: boolean | undefined;
  note?: ReactNode;
  title?: string;
  lead?: MoverTab | undefined;
};

/** `several`: the event has several windows (`WindowsNote`). `note`: the line over the card (`SoFarLine` while
 * the event has no End; the event's link on /players). `title`: the heading, "Biggest changes in this event"
 * by default. `lead`: the tab to open on when it has a row (`firstTab`). */
export function Movers({ scopes, several, note = null, title, lead }: Props) {
  const copy = useCopy();
  const id = useId();
  const tabs = MOVER_TABS.filter((t) => scopes.some((s) => t.lists.some((k) => s.lists[k])));
  const [active, setActive] = useState<MoverTab>(() => firstTab(scopes, lead));
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const current = tabs.find((t) => t.key === active) ?? tabs[0];
  /** Arrow keys, Home and End move between the tabs (WAI-ARIA tabs pattern, automatic activation). */
  const onKey = (e: KeyboardEvent, i: number) => {
    const next = tabAfter(e.key, i, tabs.length);
    const tab = next === null ? undefined : tabs[next];
    if (next === null || !tab) return;
    e.preventDefault();
    setActive(tab.key);
    buttons.current[next]?.focus();
  };
  // One section per scope and list of the active tab; the Rank tab heads its two lists by their arrow.
  const sections = scopes.flatMap((s) =>
    (current?.lists ?? []).flatMap((k) => {
      const items = s.lists[k];
      if (!items) return [];
      const up = k === "rankUp" ? true : k === "rankDown" ? false : null;
      const empty =
        k === "killsGains" && s.killsWhy ? copy.ledger.killsEmpty[s.killsWhy] : undefined;
      return [{ key: `${s.key}-${k}`, title: s.title, up, items, note: s.notes?.[k], empty }];
    }),
  );
  return (
    <section id={MOVERS_ID} aria-labelledby={`${id}-h`} className="mt-8 scroll-mt-header">
      <h2 id={`${id}-h`} className="mb-2 flex items-center gap-2 font-subhead text-display-md">
        <LookMark className="size-6 shrink-0 text-plum" />
        {title ?? copy.ledger.movers}
      </h2>
      {note}
      <WindowsNote several={several} copy={copy} />
      <div className="drawn-card">
        <div
          role="tablist"
          aria-labelledby={`${id}-h`}
          className="grid border-b border-rule"
          style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
        >
          {tabs.map((t, i) => (
            <button
              key={t.key}
              ref={(el) => {
                buttons.current[i] = el;
              }}
              id={`${id}-${t.key}`}
              role="tab"
              type="button"
              aria-selected={t.key === current?.key}
              aria-controls={`${id}-panel`}
              tabIndex={t.key === current?.key ? 0 : -1}
              onClick={() => setActive(t.key)}
              onKeyDown={(e) => onKey(e, i)}
              className="tint-button inline-flex min-h-11 flex-wrap items-center justify-center gap-x-1 border-r border-rule px-1 text-center last:border-r-0 aria-selected:bg-plum/10 aria-selected:shadow-[inset_0_-3px_0_var(--color-plum)]"
            >
              <Head word={copy.ledger[t.word]} up={t.up} copy={copy} mark={t.word} />
            </button>
          ))}
        </div>
        <div
          id={`${id}-panel`}
          role="tabpanel"
          aria-labelledby={`${id}-${current?.key}`}
          // Two lists side by side from 640 px; one list (a members-only tab) takes the whole width.
          className={`grid grid-cols-1 gap-x-6 px-3 py-2 ${sections.length > 1 ? "sm:grid-cols-2" : ""}`}
        >
          {sections.map(({ key, ...s }) => (
            <MoverList key={key} {...s} copy={copy} />
          ))}
        </div>
      </div>
    </section>
  );
}
