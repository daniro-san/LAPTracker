// The engraved true-scale map's frame (issue 928, map A2, the approved prototype of 2026-11-29), one for every
// true-scale map: the desk KvK map (KvkMapTrueScale.tsx) and the map planner (MapPlanMap.tsx). One figure in
// one drawn frame: the Y ruler, the plot (the hatched desk beyond the 1–1000 grid, the sheet with its
// graduated border and coarse grid, the mud, the paper's grain, the castle and its turrets, then the caller's
// marks), and under it the warning with the scale bar, then the X ruler. The castle's X and Y tabs stand
// outside the plot, on the Y ruler's edge and the foot's, so no mark or label covers them (D163 amendments
// 2026-11-30c and f). Everything is in the plot's pixels, from the view; nothing of it depends on a member.
// kvk-map-sheet.ts holds the steps.
import { useId, type ReactNode, type RefObject } from "react";

import { fill, plural } from "@/lib/words";

import { BORDER, mudBox, rulerOf, scaleBar, sheetPaths } from "./kvk-map-sheet";
import {
  castleSide,
  castleTicks,
  gridBox,
  projectIn,
  PX,
  turretsAt,
  type Camera,
  type Size,
} from "./kvk-map-true-scale";
import { CastlePicture, MudBand, Patterns, SHEET, tinyAt, Turret } from "./KvkMapEngraved";
import { ExpandButton } from "./MapExpand";

type View = { size: Size; cam: Camera };
type Point = { x: number; y: number };

export interface FrameWords {
  /** The warning under the plot; none on a plan, whose spots are not last known places. */
  inMap?: string;
  scale: { one: string; other: string };
  locale: string;
  /** The mud's label on the plot. */
  mud: string;
}

/** The plot's box: the card's width, as high as it is wide but, except on a phone held upright, no higher than
 * the window leaves room for the lines and buttons round it (the approved prototype's); one finger and a
 * plain wheel scroll the page. In the expanded layer (MapExpand.tsx) it is the window's height less the
 * lines round it, and one finger moves the map. */
export const PLOT =
  "relative aspect-square max-h-[max(240px,calc(100svh-240px))] min-h-[240px] w-full touch-pan-y overflow-hidden select-none max-sm:portrait:max-h-none group-data-[map-expanded]/expand:h-[calc(100dvh-13rem)] group-data-[map-expanded]/expand:max-h-none group-data-[map-expanded]/expand:touch-none";

/** The Y ruler's width and the X ruler's height: 18 px, with 12 px numbers at every text size, so larger
 * text never takes the plot's width (review of 2026-11-30, item 9). The rulers are aria-hidden; the view's
 * range is said in words under the plot. */
const RULER = "18px";
const TAB = "pointer-events-none absolute z-10 bg-ink outline-[1.5px] outline-(--map-sheet)";
const SVG = "pointer-events-none absolute inset-0 size-full";

/** The sheet's paper, border and lines over the hatched desk, with the mud. `id` names its patterns. */
function Paper({ view, id }: { view: View; id: string }) {
  const { cam, size } = view;
  const g = gridBox(cam, size);
  const box = (d: number) => ({
    x: g.x - d * PX,
    y: g.y - d * PX,
    width: g.w + 2 * d * PX,
    height: g.h + 2 * d * PX,
  });
  const { grid, crosses, bars } = sheetPaths(cam, size);
  const mud = mudBox(cam, size);
  const line = (w: number) => ({ className: "fill-none stroke-ink", strokeWidth: w * PX });
  return (
    <svg className={SVG}>
      <Patterns id={id} />
      <rect width="100%" height="100%" className="fill-(--map-desk)" />
      <rect width="100%" height="100%" fill={`url(#${id}-desk)`} />
      <rect {...box(BORDER.sheet)} className={`${SHEET} stroke-ink`} strokeWidth={0.34 * PX} />
      <MudBand id={id} box={{ x: mud.x, y: mud.y, width: mud.w, height: mud.h }} />
      <path d={grid} className="fill-none stroke-ink" strokeOpacity={0.2} strokeWidth={0.27 * PX} />
      <path
        d={crosses}
        className="fill-none stroke-ink"
        strokeOpacity={0.55}
        strokeWidth={0.3 * PX}
      />
      <path d={bars} className="fill-ink" />
      <rect {...box(BORDER.thin)} {...line(0.17)} />
      <rect {...box(BORDER.outer)} {...line(0.27)} />
      <rect {...box(BORDER.inner)} {...line(0.27)} />
      <rect {...box(0)} {...line(0.42)} />
    </svg>
  );
}

/** The castle and, once it is drawn at its size, its turrets: over the paper's grain, under every mark. */
function Landmarks({ view, castle }: { view: View; castle: Point }) {
  const c = projectIn(view.cam, view.size)(castle.x, castle.y);
  const side = castleSide(view.cam);
  const turrets = turretsAt(view.cam, view.size);
  return (
    <svg className={SVG}>
      <CastlePicture cx={c.cx} cy={c.cy} side={side} px={side} />
      {turrets?.at.map((t) => (
        <Turret key={t.name} cx={t.cx} cy={t.cy} side={turrets.side} tiny={tinyAt(side)} />
      ))}
    </svg>
  );
}

/** "Mud" in the mud's top left corner, where that is on the plot and the mud is wide enough for it. */
function MudLabel({ view, word }: { view: View; word: string }) {
  const { size } = view;
  const mud = mudBox(view.cam, size);
  const at = { x: Math.max(mud.x, 0) + 4, y: Math.max(mud.y, 0) + 2 };
  const room =
    mud.w >= 56 &&
    at.x < Math.min(mud.x + mud.w, size.w) - 30 &&
    at.y < Math.min(mud.y + mud.h, size.h) - 16;
  return (
    room && (
      <span
        data-mud-label=""
        className="pointer-events-none absolute text-xs font-semibold text-plum italic dark:text-ink"
        style={{ left: at.x, top: at.y }}
      >
        {word}
      </span>
    )
  );
}

/** Each number has its own room along its ruler, and is there only when all of it fits. */
const fits = (px: number, n: number, max: number) => {
  const half = String(n).length * 3.6 + 3;
  return px - half >= 0 && px + half <= max;
};

/** The Y ruler beside the plot, with the castle's Y tab on its edge. */
function YRuler({ view, castle }: { view: View | null; castle: Point }) {
  const down = view ? rulerOf(view.cam, view.size).down : [];
  const tick = view && castleTicks(view.cam, view.size, castle)?.down;
  return (
    <div
      aria-hidden="true"
      className="relative shrink-0 border-r border-ink"
      style={{ width: RULER }}
    >
      {down
        .filter((t) => view && fits(t.px, t.n, view.size.h))
        .map((t) => (
          <i
            key={t.n}
            className="absolute left-0 text-[12px] leading-none text-ink not-italic tabular-nums [writing-mode:vertical-rl]"
            style={{ top: t.px, width: RULER, transform: "translateY(-50%) rotate(180deg)" }}
          >
            {t.n}
          </i>
        ))}
      {tick != null && (
        <span
          data-castle-tick="down"
          className={TAB}
          style={{ right: 0, top: tick - 7, width: 5, height: 14 }}
        />
      )}
    </div>
  );
}

/** Under the plot: the warning, the scale bar and the castle's X tab on its top edge. */
function Foot({ view, castle, words }: { view: View | null; castle: Point; words: FrameWords }) {
  const bar = view && scaleBar(view.cam);
  const tick = view && castleTicks(view.cam, view.size, castle)?.across;
  return (
    // Its text clears the castle's X tab on its top edge, and takes the whole width where Expand has no room
    // beside it (large text): Expand then goes under it, at its right (panel, round 2).
    <div className="relative flex flex-wrap items-center justify-end gap-x-1 border-t border-ink ps-1.5 text-xs leading-tight">
      <div className="flex min-w-[min(100%,12rem)] flex-1 flex-wrap items-center justify-center gap-x-4 pt-1.5 pb-px">
        {words.inMap && <p className="m-0 text-center font-semibold text-balance">{words.inMap}</p>}
        {bar && (
          <p
            data-scale=""
            className="m-0 flex max-w-full flex-wrap items-center justify-center gap-x-1.5 text-center tabular-nums"
          >
            <span>{fill(plural(bar.n, words.scale, words.locale), { n: bar.n })}</span>
            <i
              className="block h-[7px] border-[1.5px] border-t-0 border-ink"
              style={{ width: bar.px }}
            />
          </p>
        )}
      </div>
      {/* Expand, at the foot's right end: off the plot, where no mark sits (review of 2026-11-30). */}
      <ExpandButton />
      {tick != null && (
        <span
          data-castle-tick="across"
          className={TAB}
          style={{ left: `calc(${RULER} + ${tick - 7}px)`, top: -1, width: 14, height: 5 }}
        />
      )}
    </div>
  );
}

/** The X ruler under the foot. */
function XRuler({ view }: { view: View | null }) {
  const across = view ? rulerOf(view.cam, view.size).across : [];
  return (
    <div aria-hidden="true" className="relative border-t border-ink" style={{ height: RULER }}>
      {across
        .filter((t) => view && fits(t.px, t.n, view.size.w))
        .map((t) => (
          <i
            key={t.n}
            className="absolute top-0 -translate-x-1/2 text-[12px] text-ink not-italic tabular-nums"
            style={{ left: `calc(${RULER} + ${t.px}px)`, lineHeight: RULER }}
          >
            {t.n}
          </i>
        ))}
    </div>
  );
}

/**
 * The framed map: the rulers, the plot with the sheet under the caller's `children`, the foot and the castle's
 * tabs. `plot` is where d3-zoom listens; `attrs` go on the plot.
 */
export function MapFrame({
  view,
  castle,
  words,
  plot,
  attrs,
  strip,
  children,
}: {
  view: View | null;
  castle: Point;
  words: FrameWords;
  plot?: RefObject<HTMLDivElement | null> | undefined;
  /** The plot's own attributes: the desk map makes it a focusable, labelled group; the planner keeps it
   * aria-hidden. What is drawn in it is always aria-hidden. */
  attrs: Record<string, unknown> & { className?: string };
  /** Under the plot, in the frame: the desk map's chosen member's strip. */
  strip?: ReactNode;
  children: ReactNode;
}) {
  const id = `m${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { className = "", ...rest } = attrs;
  return (
    <figure
      data-frame=""
      className="engraved relative m-0 mt-1 border-2 border-ink bg-(--map-sheet)"
    >
      <div className="flex">
        <YRuler view={view} castle={castle} />
        <div className="relative min-w-0 flex-1">
          <div ref={plot} className={`group/plot ${PLOT} ${className}`} {...rest}>
            {view && (
              <div aria-hidden="true" className="absolute inset-0">
                <Paper view={view} id={id} />
                {/* The paper's grain (`.map-grain`, app/globals.css): one tile, painted once. */}
                <div className="map-grain pointer-events-none absolute inset-0" />
                <MudLabel view={view} word={words.mud} />
                <Landmarks view={view} castle={castle} />
                {children}
              </div>
            )}
            {/* The keyboard's focus ring, over everything drawn (the plot itself is under its layers). */}
            <span className="pointer-events-none absolute inset-0 z-20 hidden outline-3 -outline-offset-3 outline-plum group-focus-visible/plot:block" />
          </div>
        </div>
      </div>
      {strip}
      <Foot view={view} castle={castle} words={words} />
      <XRuler view={view} />
    </figure>
  );
}
