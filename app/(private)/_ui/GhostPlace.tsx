"use client";

// An older place on a map (issue 1044; D163 amendment 2026-11-30d): wherever the desk writes a member's place
// with its time, a tap shows that place on the map round it, see-through with a dashed outline, labelled
// "Place at {time} ST, not where they are now", drawn as the member's building, see-through, on a dashed
// ground, while the member's newest last known place stays solid. A
// caller passes only the place and its time (`GhostPlace`); the map round it (the host) provides
// `GhostContext` with what a tap does and the words, and draws the place with `GhostMark` and `GhostLine`.
// Without a host the caller writes the place as text. Own alliance only, on the desk; nothing goes to the
// address, storage, logs or analytics.
import { createContext, use } from "react";

import { mudWords, type MudWords } from "@/lib/kvk-mud";
import type { PlaceAt } from "@/lib/private/kvk-map-words";
import { fill } from "@/lib/words";

import { Building } from "./KvkMapEngraved";

export type { PlaceAt };

/** The host's words: how a place is written, the line that says it can be tapped, the older place's line,
 * its tag on the plot and how to hide it, and the mud's words. */
export interface GhostWords {
  place: string;
  tap: string;
  label: string;
  tag: string;
  hide: string;
  mud: MudWords;
}

/** What a map that can show an older place gives the places written round it. */
export interface GhostHost {
  show: (place: PlaceAt) => void;
  words: GhostWords;
}

export const GhostContext = createContext<GhostHost | null>(null);

/** A written place that a tap shows on the host's map: a 44 px button with the place's words. */
export function GhostPlace({ x, y, time }: PlaceAt) {
  const host = use(GhostContext);
  if (!host) return null;
  return (
    <button
      type="button"
      data-ghost-place=""
      className="tint-button inline-flex min-h-11 items-center font-semibold tabular-nums underline underline-offset-4"
      onClick={() => host.show({ x, y, time })}
    >
      {fill(host.words.place, { x, y })}
    </button>
  );
}

/** "Place at 14:07 ST, not where they are now · 12 tiles from the mud". */
export const ghostLine = (g: PlaceAt, words: GhostWords) =>
  `${fill(words.label, { time: g.time })} · ${mudWords(g, words.mud)}`;

/** The tag beside the older place on the plot: its time and its distance from the mud. */
export const ghostTag = (g: PlaceAt, words: GhostWords) => [
  fill(words.tag, { time: g.time }),
  mudWords(g, words.mud),
];

/** The older place, drawn round its point: its ground `side` across with a dashed outline, and the member's
 * engraved building at `unit` per drawing unit (the plot's PX), see-through (owner, 2026-11-30), while
 * their newest place stays solid. The ground is the bases' ground tone, larger than the building, so it reads at every zoom. */
export const GhostMark = (props: { cx: number; cy: number; side: number; unit: number }) => {
  const { cx, cy, side, unit } = props;
  return (
    <g data-ghost-place-mark="">
      <rect
        data-ghost=""
        x={cx - side / 2}
        y={cy - side / 2}
        width={side}
        height={side}
        className="fill-[color-mix(in_srgb,var(--map-desk)_45%,var(--map-sheet))] stroke-ink/80"
        strokeWidth={1.5}
        strokeDasharray="4 3"
        vectorEffect="non-scaling-stroke"
      />
      <g opacity={0.4} transform={`translate(${cx} ${cy}) scale(${unit})`}>
        <Building />
      </g>
    </g>
  );
};

/** The older place's line beside the map, with the 44 px button that hides it. */
export const GhostLine = ({
  ghost,
  words,
  onHide,
}: {
  ghost: PlaceAt;
  words: GhostWords;
  onHide: () => void;
}) => (
  <div className="mt-1 flex flex-wrap items-center gap-x-2">
    <p role="status" className="min-w-0 flex-1 text-body-sm font-medium tabular-nums">
      {ghostLine(ghost, words)}
    </p>
    <button
      type="button"
      className="tint-button inline-flex min-h-11 items-center px-2 text-body-sm font-semibold underline"
      onClick={onHide}
    >
      {words.hide}
    </button>
  </div>
);
