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
import {
  Building,
  CastlePicture,
  Dial,
  EDGE_ARROW,
  GRID_KEY,
  Ground,
  Jar,
  MudBand,
  Other,
  Patterns,
  Plate,
  Rings,
  Swatch,
} from "./KvkMapEngraved";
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
      <div className="flex min-w-[min(16rem,100%)] flex-1 items-center gap-1">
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

/** How to use the map, behind one fold right under it (issue 913): Fit's and a tap's line, and at true scale how to
 * zoom. */
export const HowTo = ({ words, trueScale }: { words: MapModel["words"]; trueScale: boolean }) => (
  <details data-how="" className="group/set mt-1 text-body-sm leading-snug">
    <summary className="tint-button flex min-h-11 cursor-pointer list-none items-center font-semibold text-plum [&::-webkit-details-marker]:hidden">
      {words.how.head}
      <Caret />
    </summary>
    <p>{words.how.tap}</p>
    {trueScale && <p className="mt-1">{words.zoomHint}</p>}
  </details>
);

/** The legend's callout: a "+" where the line ends. */
const CALLOUT_PLUS = "M11 12h4M13 10v4";

/** The square map's swatches, 16 px. */
const SWATCH: Partial<Record<NonNullable<LegendRow["mark"]>, ReactNode>> = {
  castle: <Castle cx={0} cy={0} size={11} />,
  group: <Group cx={0} cy={0} />,
  shield: <House shield cx={0} cy={0} />,
};

/** The engraved map's swatches (issue 928): each mark as the plot draws it, in its own box. */
const ENGRAVED_SWATCH: Partial<Record<NonNullable<LegendRow["mark"]>, [string, ReactNode]>> = {
  castle: ["0 0 1000 1000", <CastlePicture key="c" cx={500} cy={517} side={1000} px={60} />],
  group: ["-6.5 -6.5 13 13", <Rings key="g" />],
  shield: [
    "-7.5 -8 15 15",
    <g key="s">
      <Jar />
      <Building />
    </g>,
  ],
  footprint: [
    "-8 -9 16 16",
    <g key="f">
      <Ground x={0} y={0} side={11} />
      <Building />
    </g>,
  ],
  beyond: [
    "0 0 12 12",
    <g key="b">
      <Patterns id="legend" />
      <rect width={12} height={12} className="fill-(--map-desk)" />
      <rect width={12} height={12} fill="url(#legend-desk)" />
    </g>,
  ],
  mud: [
    "0 0 16 16",
    <g key="m">
      <Patterns id="legend-m" unit={0.5} />
      <MudBand id="legend-m" unit={0.5} box={{ x: 1, y: 1, width: 14, height: 14 }} />
    </g>,
  ],
  other: ["-3.5 -3.5 7 7", <Other key="o" />],
  callout: [
    "-7 -7 24 24",
    <g key="k">
      <line x1={0} y1={0} x2={13} y2={12} className="stroke-ink" strokeWidth={0.6} />
      <path d={CALLOUT_PLUS} className="stroke-ink" strokeWidth={0.8} />
      <Rings />
    </g>,
  ],
  dial: ["-22 -22 44 44", <Dial key="d" angle={-35} />],
  edge: [
    "-9 -9 27 18",
    <g key="e">
      <path d={EDGE_ARROW} className="fill-ink" />
      <circle r={7.5} className="fill-(--map-sheet) stroke-ink" strokeWidth={1.2} />
    </g>,
  ],
  sheet: [
    "0 0 16 12",
    <g key="h" className="fill-none stroke-ink">
      <rect x={0.5} y={0.5} width={15} height={11} strokeWidth={1} />
      <path d={GRID_KEY} strokeOpacity={0.3} strokeWidth={1} />
    </g>,
  ],
  trail: [
    "-6 -6 12 12",
    <g key="t" className="fill-plum/70">
      <polyline points="-4,4 0,-1 4,2" className="fill-none stroke-plum/50" strokeWidth={1} />
      <rect x={-5.5} y={2.5} width={3} height={3} />
      <circle cx={0} cy={-1} r={1.2} />
      <circle cx={4} cy={2} r={3} className="fill-none stroke-plum" strokeWidth={0.8} />
    </g>,
  ],
  ghost: ["-8 -9 16 16", <GhostMark key="gh" cx={0} cy={0} side={11} unit={1} />],
};

/** The engraved map's legend: the reading's shield and kills rows with their counts, then what each of its
 * own marks is, as the approved prototype lists them. */
function engravedRows(model: MapModel): { marks: LegendRow[]; sheet: LegendRow[] } {
  const { legend } = model.words;
  const row = (mark: LegendRow["mark"], label: string): LegendRow => ({ mark, label, count: null });
  return {
    marks: [
      ...model.legend.filter((r) => r.mark !== "castle" && r.mark !== "group"),
      ...(model.scene.clusters.length > 0 ? [row("other", legend.other)] : []),
      row("group", legend.group),
      row("callout", legend.callout),
      row("castle", legend.castle),
      row("mud", legend.mud),
      row("dial", legend.dial),
      row("edge", legend.edge),
      row("trail", legend.trail),
      row("ghost", legend.ghost),
      row(null, legend.hidden),
    ],
    // The decoration, behind one disclosure (review of 2026-11-30, item 12).
    sheet: [
      row("footprint", legend.footprint),
      row("sheet", legend.sheet),
      row("beyond", legend.beyond),
    ],
  };
}

/** The engraved map's legend: what each mark is, then how to read the sheet behind a disclosure. */
function EngravedLegend({ model }: { model: MapModel }) {
  const { marks, sheet } = engravedRows(model);
  return (
    <>
      <Legend rows={marks} engraved />
      <details className="group/set border-t border-rule text-body-sm">
        <summary className="tint-button flex min-h-11 cursor-pointer list-none items-center font-semibold text-plum [&::-webkit-details-marker]:hidden">
          {model.words.legend.sheetHead}
          <Caret />
        </summary>
        <Legend rows={sheet} engraved />
      </details>
    </>
  );
}

/** A row's drawing: the engraved one (a kills band's plate included), or the square map's. */
function SwatchOf({ row, engraved }: { row: LegendRow; engraved: boolean }) {
  if (engraved && row.band)
    return (
      <Swatch box="-3.3 3.05 6.6 3.7">
        <Plate band={row.band} />
      </Swatch>
    );
  const art = engraved && row.mark ? ENGRAVED_SWATCH[row.mark] : undefined;
  if (art) return <Swatch box={art[0]}>{art[1]}</Swatch>;
  const square = row.mark ? SWATCH[row.mark] : undefined;
  return square ? (
    <svg viewBox="-6 -6 12 12" aria-hidden="true" className="size-4 shrink-0">
      {square}
    </svg>
  ) : (
    <span className={`${engraved ? "size-11" : "size-4"} shrink-0`} />
  );
}

/** Each mark drawn on its own with its words and count. */
const Legend = ({ rows, engraved }: { rows: LegendRow[]; engraved: boolean }) => (
  <ul className="mt-2 text-body-sm">
    {rows.map((row) => (
      <li key={row.label} className="flex min-h-6 items-center gap-2 border-t border-rule py-1">
        <SwatchOf row={row} engraved={engraved} />
        <span className="min-w-0 flex-1">{row.label}</span>
        {row.count && <span className="font-semibold tabular-nums">{row.count}</span>}
      </li>
    ))}
  </ul>
);

/** What the map shows, whichever caller draws it (the KvK map, the Now view): the lines round it, the
 * readout's items, the scene and its words, the members with no marker and the legend. */
export type MapModel = Pick<
  CardModel,
  "event" | "above" | "below" | "items" | "scene" | "words" | "absent" | "legend"
> & { labels: Pick<CardModel["labels"], "prompt" | "promptA2" | "stepPrev" | "stepNext"> };

/** The map and everything that is made from the same data. `live` is where a member's timeline comes
 * from: the KvK map's readings, with their check; the Now view carries its trails in the scene. */
export function MapShown({
  model,
  live,
  notice,
  trueScale,
  above,
}: {
  model: MapModel;
  live: Pick<TimelineSource, "check" | "checking" | "version">;
  notice: Notice | null;
  trueScale: boolean;
  /** The caller's own controls between the lines and the map (the Now view's trail range). */
  above?: ReactNode;
}) {
  const { labels } = model;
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
      prompt={trueScale ? labels.promptA2 : labels.prompt}
      words={{ earlier: labels.stepPrev, later: labels.stepNext }}
    >
      <TimelineContext value={{ url, event, ...live }}>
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
      {above}
      <figure className="ph-no-capture mt-1">
        {trueScale ? <MapExpand words={model.words.expand}>{readout}</MapExpand> : readout}
      </figure>
      <HowTo words={model.words} trueScale={trueScale} />
      <Lines lines={model.below} />
      {model.absent.map((group) => (
        <Absent key={group.why} {...group} />
      ))}
      {trueScale ? (
        <EngravedLegend model={model} />
      ) : (
        <Legend rows={model.legend} engraved={false} />
      )}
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
        <MapShown
          model={model}
          live={{ ...live, version: list.version }}
          notice={notice}
          trueScale={trueScale}
        />
      ) : (
        <p role="status" className="mt-1 text-body-sm">
          {labels.missing}
        </p>
      )}
    </>
  );
}
