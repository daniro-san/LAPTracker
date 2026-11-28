"use client";

// The KvK map card's content (D163 amendment 2026-11-28f), drawn from its words (kvk-map-card-data.ts): the
// KvK and reading pickers, the reading's time, the readout round the scene, and under it the lines, the
// members with no marker by why, and the legend. While the KvK runs it checks for a new reading on its own
// (kvk-map-live.ts), without reloading Insights. The readout and the scene follow a member by uid, so the
// zoom, filters and chosen member stay. The figure and the name lists are ph-no-capture.
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import { Readout } from "@/app/_ui/charts/Readout";

import { Caret } from "./InsightsSets";
import type { CardModel, LegendRow, Picker } from "./kvk-map-card-data";
import { checked, waitFor, whenDue, type AskPart } from "./kvk-map-live";
import { Castle, Group, House } from "./KvkMapArt";
import { KvkMapScene } from "./KvkMapScene";
import { KvkReadingSelect } from "./KvkReadingSelect";

/** The model the server gave, or what a check made of it. A new one from the server (another KvK or reading
 * was opened) always wins. */
function useLive(given: CardModel): CardModel {
  const [live, setLive] = useState({ given, model: given, failed: 0 });
  const now = live.given === given ? live : { given, model: given, failed: 0 };
  const { model, failed } = now;
  const { waitMs } = model.list;
  useEffect(() => {
    if (waitMs === null) return;
    return whenDue(waitFor(waitMs, failed > 0), (signal) => {
      const ask = (async (part: string) => {
        const res = await fetch(`${model.url}&part=${part}`, { signal });
        return res.ok ? ((await res.json()) as unknown) : null;
      }) as AskPart;
      void checked(model, ask)
        .catch(() => null)
        .then((next) => {
          if (signal.aborted) return;
          setLive({ given, model: next ?? model, failed: next ? 0 : failed + 1 });
        });
    });
  }, [given, model, waitMs, failed]);
  return model;
}

const STEP =
  "tint-button flex min-h-11 min-w-11 shrink-0 items-center justify-center text-lg font-semibold";

function Step({ to, label, glyph }: { to: string | undefined; label: string; glyph: string }) {
  return to ? (
    <Link href={to} scroll={false} prefetch={false} aria-label={label} className={STEP}>
      <span aria-hidden="true">{glyph}</span>
    </Link>
  ) : (
    <span aria-hidden="true" className={`${STEP} opacity-40`}>
      {glyph}
    </span>
  );
}

/** ‹ the select ›: the readings in time order, each with its own address, and the way back to the newest. */
function Readings({ model }: { model: CardModel }) {
  const { labels, list } = model;
  const { options, chosen }: Picker = list.readings;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      <Step to={options[chosen - 1]?.href} label={labels.prev} glyph="‹" />
      <KvkReadingSelect label={labels.reading} chosen={chosen} options={options} />
      <Step to={options[chosen + 1]?.href} label={labels.next} glyph="›" />
      {list.latest && (
        <Link
          href={list.latest}
          scroll={false}
          prefetch={false}
          className="tint-button inline-flex min-h-11 items-center px-2 text-body-sm font-semibold underline"
        >
          {labels.latest}
        </Link>
      )}
    </div>
  );
}

const Lines = ({ lines }: { lines: string[] }) => (
  <div className="mt-1 text-body-sm leading-snug tabular-nums">
    {lines.map((line) => (
      <p key={line}>{line}</p>
    ))}
  </div>
);

/** Members with no marker for one reason, by name behind a tap. */
function Absent({ title, members }: CardModel["absent"][number]) {
  return (
    <details className="group/set ph-no-capture mt-2">
      <summary className="tint-button flex min-h-11 cursor-pointer list-none items-center font-semibold text-plum [&::-webkit-details-marker]:hidden">
        {title}
        <Caret />
      </summary>
      <ul className="ms-1 mb-2 grid grid-cols-2 gap-x-4 border-s-2 border-plum/30 ps-3 sm:grid-cols-3">
        {members.map(({ uid, name }) => (
          <li key={uid} className="flex min-h-11 min-w-0 items-center">
            <bdi translate="no" className="name-fit min-w-0">
              {name}
            </bdi>
          </li>
        ))}
      </ul>
    </details>
  );
}

const SWATCH: Record<NonNullable<LegendRow["mark"]>, ReactNode> = {
  castle: <Castle cx={0} cy={0} size={11} />,
  group: <Group cx={0} cy={0} />,
  shield: <House shield cx={0} cy={0} />,
};

/** Each mark drawn on its own, 16 px, with its words and count. */
const Legend = ({ rows }: { rows: LegendRow[] }) => (
  <ul className="mt-2 text-body-sm">
    {rows.map(({ mark, label, count }) => (
      <li key={label} className="flex min-h-6 items-center gap-2 border-t border-rule py-1">
        {mark ? (
          <svg viewBox="-6 -6 12 12" aria-hidden="true" className="size-4 shrink-0">
            {SWATCH[mark]}
          </svg>
        ) : (
          <span className="size-4 shrink-0" />
        )}
        <span className="min-w-0 flex-1">{label}</span>
        {count && <span className="font-semibold tabular-nums">{count}</span>}
      </li>
    ))}
  </ul>
);

/** `children` (the castle form) comes from the server and stays through a check. */
export function KvkMapBody({ model: given, children }: { model: CardModel; children: ReactNode }) {
  const model = useLive(given);
  const { labels, list } = model;
  return (
    <>
      <p className="text-body-sm text-ink/80">{model.based}</p>
      {list.events && (
        <div className="mt-1 flex">
          <KvkReadingSelect label={labels.event} {...list.events} />
        </div>
      )}
      <Readings model={model} />
      <Lines lines={model.above} />
      <figure className="ph-no-capture mt-1">
        <Readout
          key={model.event}
          id="kvk-map"
          items={model.items}
          initial={null}
          prompt={labels.prompt}
          words={{ earlier: labels.stepPrev, later: labels.stepNext }}
        >
          <KvkMapScene data={model.scene} words={model.words} />
        </Readout>
      </figure>
      <Lines lines={model.below} />
      {model.absent.map((group) => (
        <Absent key={group.title} {...group} />
      ))}
      <Legend rows={model.legend} />
      {children}
    </>
  );
}
