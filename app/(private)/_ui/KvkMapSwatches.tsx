"use client";

// The map legend's swatches (issues 928, 1044; the war room's city and planned city, D187): each mark drawn
// on its own, as the engraved plot or the square map draws it. One table for every map's legend (KvkMapBody.tsx).
import type { ReactNode } from "react";

import { GhostMark } from "./GhostPlace";
import type { LegendRow } from "./kvk-map-card-data";
import { Hatches } from "./kvk-map-hatches";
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
import { PlannedFrame } from "./RoomCityLayer";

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
  area: ["-4.5 -4.5 9 9", <Other key="a" heavy />],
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
  city: [
    "0 0 16 16",
    <g key="ci">
      <Hatches id="legend-ci" u={1} />
      <rect
        x={1.5}
        y={1.5}
        width={13}
        height={13}
        className="fill-(--map-sheet) stroke-(--map-line)"
      />
      <rect x={1.5} y={1.5} width={13} height={13} fill="url(#legend-ci-city)" />
    </g>,
  ],
  planned: ["-10 -10 20 20", <PlannedFrame key="pl" side={13} u={1} contested={false} />],
  contested: ["-10 -10 20 20", <PlannedFrame key="co" side={13} u={1} contested />],
};

/** A row's drawing: the engraved one (a kills band's plate included), or the square map's. */
export function SwatchOf({ row, engraved }: { row: LegendRow; engraved: boolean }) {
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
