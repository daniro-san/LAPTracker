"use client";

// The KvK map card's content (D163 amendment 2026-11-28f), drawn from its words (kvk-map-card-data.ts): the
// KvK and reading pickers, the reading's time, the readout round the scene, and under it the lines, the
// members with no marker by why, and the legend; with its reading gone, only the pickers and that it is gone.
// While the KvK runs it checks the stored readings on its own, and also when a timeline finds they changed
// (kvk-map-live.ts), without reloading Insights. The readout and the scene follow a member by uid, so the
// zoom, filters and chosen member stay, and a line under the plot says when the open reading's map changed. The figure and the name lists are ph-no-capture.
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { Readout } from "@/app/_ui/charts/Readout";

import { GhostMark } from "./GhostPlace";
import { Caret } from "./InsightsSets";
import type { CardModel, LegendRow, OpenModel, Picker } from "./kvk-map-card-data";
import { checked, noticeOf, waitFor, whenDue, type AskPart, type Notice } from "./kvk-map-live";
import { Castle, Group, House } from "./KvkMapArt";
import { KvkMapScene } from "./KvkMapScene";
import { TimelineContext, type TimelineSource } from "./KvkMapTimeline";
import { KvkReadingSelect } from "./KvkReadingSelect";
import { MapExpand } from "./MapExpand";

/** The true-scale map, loaded only when its flag is on: d3-zoom stays off the page otherwise (D175). */
const KvkMapTrueScale = dynamic(() => import("./KvkMapTrueScale").then((m) => m.KvkMapTrueScale));

interface Live {
  given: OpenModel;
  model: OpenModel;
  failed: number;
  checking: boolean;
  notice: Notice | null;
}

/** The model the server gave, or what a check made of it. A new one from the server (another KvK or reading
 * was opened) always wins. `check` checks at once, also for a KvK that is over; only one check runs. */
function useLive(given: OpenModel) {
  const first: Live = { given, model: given, failed: 0, checking: false, notice: null };
  const [live, setLive] = useState(first);
  const now = live.given === given ? live : first;
  const { model, failed, checking, notice } = now;
  const { waitMs } = model.list;
  useEffect(() => {
    if (waitMs === null && !checking) return;
    return whenDue(checking ? 0 : waitFor(waitMs ?? 0, failed), (signal) => {
      const ask = (async (part: string) => {
        const res = await fetch(`${model.url}&part=${part}`, { signal });
        if (res.status === 404) return "gone";
        return res.ok ? ((await res.json()) as unknown) : null;
      }) as AskPart;
      void checked(model, ask)
        .catch(() => null)
        .then((next) => {
          if (signal.aborted) return;
          const after = next
            ? { model: next, failed: 0, notice: noticeOf(model, next, notice) }
            : { model, failed: failed + 1, notice };
          setLive({ given, ...after, checking: false });
        });
    });
  }, [given, model, waitMs, failed, checking, notice]);
  return { model, notice, checking, check: () => setLive({ ...now, checking: true }) };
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

/** The way back to the newest reading. It goes at the KvK's End: if it has the focus then, the reading
 * picker gets it. */
function Latest({ href, label }: { href: string; label: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    const link = ref.current;
    const picker = link?.parentElement?.querySelector("select");
    return () => {
      if (document.activeElement === link) picker?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <Link
      ref={ref}
      href={href}
      scroll={false}
      prefetch={false}
      className="tint-button inline-flex min-h-11 items-center px-2 text-body-sm font-semibold underline"
    >
      {label}
    </Link>
  );
}

/** ‹ the select ›: the readings in time order, each with its own address, and the way back to the newest,
 * which goes under them on a phone so the select keeps its width. */
function Readings({ model }: { model: OpenModel }) {
  const { labels, list } = model;
  const { options, chosen }: Picker = list.readings;
  const next = chosen < 0 ? undefined : options[chosen + 1];
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      <div className="flex min-w-64 flex-1 items-center gap-1">
        <Step to={options[chosen - 1]?.href} label={labels.prev} glyph="‹" />
        <KvkReadingSelect label={labels.reading} chosen={chosen} options={options} />
        <Step to={next?.href} label={labels.next} glyph="›" />
      </div>
      {list.latest && <Latest href={list.latest} label={labels.latest} />}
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
  footprint: (
    <rect
      x={-4}
      y={-4}
      width={8}
      height={8}
      className="fill-ink/20 stroke-ink/60"
      strokeWidth={1}
    />
  ),
  castleSquare: (
    <g className="fill-ink/45">
      <rect
        x={-5.5}
        y={-5.5}
        width={11}
        height={11}
        className="fill-ink/10 stroke-ink/60"
        strokeWidth={1}
      />
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sy) => (
          <rect key={`${sx},${sy}`} x={sx * 4 - 1.5} y={sy * 4 - 1.5} width={3} height={3} />
        )),
      )}
    </g>
  ),
  beyond: <rect x={-6} y={-6} width={12} height={12} className="fill-ink/10" />,
  trail: (
    <g className="fill-plum/70">
      <polyline points="-4,4 0,-1 4,2" className="fill-none stroke-plum/50" strokeWidth={1} />
      <rect x={-5.5} y={2.5} width={3} height={3} />
      <circle cx={0} cy={-1} r={1.2} />
      <circle cx={4} cy={2} r={3} className="fill-none stroke-plum" strokeWidth={0.8} />
    </g>
  ),
  ghost: <GhostMark cx={0} cy={0} side={10} />,
};

/** The true-scale plot's own rows: what its footprints, the castle's square, the grey beyond the grid, a
 * member's trail and an older place are. */
const trueScaleRows = ({ legend }: CardModel["words"]): LegendRow[] =>
  (["footprint", "castleSquare", "beyond", "trail", "ghost"] as const).map((mark) => ({
    mark,
    label: legend[mark],
    count: null,
  }));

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

/** The map and everything that is made from the same reading. */
function Shown({
  model,
  live,
  notice,
  trueScale,
}: {
  model: CardModel;
  live: Pick<TimelineSource, "check" | "checking">;
  notice: Notice | null;
  trueScale: boolean;
}) {
  const { labels, list } = model;
  const Scene = trueScale ? KvkMapTrueScale : KvkMapScene;
  // At true scale the place's distance from the mud stands beside it (issue 1044).
  const items = model.items.map(({ mudLine, ...item }) =>
    trueScale && mudLine ? { ...item, line: mudLine } : item,
  );
  const { url, event } = model.scene.timeline;
  // At true scale, Expand gives the scene and its readout line the whole window (issue 1071).
  const readout = (
    <Readout
      key={model.event}
      id="kvk-map"
      items={items}
      initial={null}
      prompt={labels.prompt}
      words={{ earlier: labels.stepPrev, later: labels.stepNext }}
    >
      <TimelineContext value={{ url, event, version: list.version, ...live }}>
        <Scene
          data={model.scene}
          words={model.words}
          notice={notice && model.words.notices[notice]}
        />
      </TimelineContext>
    </Readout>
  );
  return (
    <>
      <Lines lines={model.above} />
      <figure className="ph-no-capture mt-1">
        {trueScale ? <MapExpand words={model.words.expand}>{readout}</MapExpand> : readout}
      </figure>
      <Lines lines={model.below} />
      {model.absent.map((group) => (
        <Absent key={group.why} {...group} />
      ))}
      <Legend rows={trueScale ? [...model.legend, ...trueScaleRows(model.words)] : model.legend} />
    </>
  );
}

/** `trueScale` draws the map at true scale (issue 928, the `kvk-map-a2` flag). */
export function KvkMapBody({
  model: given,
  trueScale = false,
}: {
  model: OpenModel;
  trueScale?: boolean;
}) {
  const { model, notice, ...live } = useLive(given);
  const { labels, list } = model;
  return (
    <>
      {model.kind === "map" && <p className="text-body-sm text-ink/80">{model.based}</p>}
      {list.events && (
        <div className="mt-1 flex">
          <KvkReadingSelect label={labels.event} {...list.events} />
        </div>
      )}
      <Readings model={model} />
      {model.kind === "map" ? (
        <Shown model={model} live={live} notice={notice} trueScale={trueScale} />
      ) : (
        <p role="status" className="mt-1 text-body-sm">
          {labels.missing}
        </p>
      )}
    </>
  );
}
