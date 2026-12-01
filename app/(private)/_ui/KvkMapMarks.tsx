"use client";

// What the desk's true-scale KvK map draws over its frame's sheet (KvkMapFrame.tsx), at one view: each
// member's 3 × 3 ground up close, the followed member's trail, other alliances, the marks (buildings with their
// kills plates, shields, groups' rings, the chosen member's ring), the groups' numbers, the boxed name tags,
// a tapped turret's name, the castle's dial when it is out of view, and the tap targets on top. Drawings are
// KvkMapEngraved.tsx's; where things go is kvk-map-true-scale.ts's and kvk-map-view.ts's.

import { ENGRAVED } from "./kvk-map-art-size";
import { labelRoom } from "./kvk-map-sheet";
import {
  castleAway,
  castleSide,
  groundSide,
  HIT_PX,
  offPlot,
  pastEdgeOf,
  projectIn,
  PX,
  turretsAt,
  type CastleAway,
  type Size,
  type TurretName,
} from "./kvk-map-true-scale";
import {
  labelsOf,
  linesOf,
  placeOf,
  roomIn,
  type LabelBox,
  type Marker,
  type Point,
  type SceneData,
  type SceneDot,
  type SceneState,
} from "./kvk-map-view";
import type { SceneWords } from "./KvkMapControls";
import {
  Building,
  ChosenRing,
  Dial,
  EDGE_ARROW,
  Ground,
  Jar,
  Other,
  Plate,
  Rings,
} from "./KvkMapEngraved";
import { FollowLayer, TrailTags, type Follow } from "./KvkMapFollow";
import { Label, targetOf } from "./KvkMapScene";
import type { View } from "./useMapView";

/** A name tag's padding and ring, in pixels: px-1 each side and the 1 px line. */
const TAG_PAD = 10;
const widths = new Map<string, number>();
let pen: CanvasRenderingContext2D | null | undefined;

/** The page's text size against the normal 16 px: tags, at text-xs, grow with it (200 % text is 2). */
const textScale = () =>
  typeof document === "undefined"
    ? 1
    : parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;

/** A line's width in its tag, measured once per line and text size with the tag's own font (canvas
 * `measureText`), so a tag is as wide as its text and never shows "…" where there is room. Without a canvas
 * (a test, the server), null: the room's letter estimate stands. */
function measured(line: string, text: number): number | null {
  const key = `${text} ${line}`;
  const known = widths.get(key);
  if (known !== undefined) return known;
  if (pen === undefined)
    pen =
      typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (!pen) return null;
  pen.font = `600 ${12 * text}px ${getComputedStyle(document.body).fontFamily}`;
  const w = Math.ceil(pen.measureText(line).width) + TAG_PAD * text;
  // Kept only once the page's fonts are in: a fallback font's width would stay wrong.
  if (document.fonts.status === "loaded") widths.set(key, w);
  return w;
}
const SVG = "pointer-events-none absolute inset-0 size-full";

/** A box in pixels as the share of the plot the labels' CSS places it by. */
const shareOf = (b: { x: number; y: number; w: number; h: number }, { w, h }: Size) => ({
  x: (b.x / w) * 100,
  w: (b.w / w) * 100,
  y: (b.y / h) * 100,
  h: (b.h / h) * 100,
});

/** A drawing in the square plot's units at a point in pixels, at the phone's size. */
const scaled = (p: { cx: number; cy: number }) => `translate(${p.cx} ${p.cy}) scale(${PX})`;

/** The castle's dial at the plot's edge, a 44 px tap that goes to it, and "Castle" beside it. */
function CastleMark({ away, size, word }: { away: CastleAway; size: Size; word: string }) {
  const box = {
    x: Math.min(Math.max(away.at.cx - 40, 2), size.w - 82),
    y: away.at.cy + (away.at.cy > size.h / 2 ? -42 : 24),
    w: 80,
    h: 20,
  };
  return (
    <>
      <svg
        data-castle-go=""
        className="pointer-events-auto absolute size-11 cursor-pointer overflow-visible"
        style={{ left: away.at.cx - 22, top: away.at.cy - 22 }}
        viewBox="-22 -22 44 44"
      >
        <Dial angle={away.angle} />
      </svg>
      <Label box={{ ...shareOf(box, size), ax: 0.5, ay: 0.5 }} lines={[word]} tag />
    </>
  );
}

/** Members Fit leaves out: an arrow at the edge towards them with how many, a tap that frames them all. */
export function PastEdge({ data, view }: { data: SceneData; view: View }) {
  const { cam, size } = view;
  return pastEdgeOf(data, cam, size, offPlot(data, cam, size)).map((m) => (
    <span
      key={m.members[0]}
      data-past-edge=""
      className="pointer-events-auto absolute flex size-11 -translate-1/2 cursor-pointer items-center justify-center"
      style={{ left: m.at.cx, top: m.at.cy }}
    >
      <svg viewBox="-11 -11 22 22" className="absolute inset-0 size-full overflow-visible">
        <g transform={`rotate(${m.angle})`}>
          <path d={EDGE_ARROW} className="fill-ink stroke-(--map-sheet)" strokeWidth={1.5} />
        </g>
        <circle r={7.5} className="fill-(--map-sheet) stroke-ink" strokeWidth={1.2} />
      </svg>
      <span className="relative text-xs leading-none font-semibold tabular-nums">
        {m.members.length}
      </span>
    </span>
  ));
}

/** The marks again as targets, above the labels: a tap on a building is always that building. */
const Targets = ({ marks }: { marks: Marker[] }) => (
  <svg className={SVG}>
    {marks.map((m) => (
      <circle
        key={m.members[0]}
        cx={m.cx}
        cy={m.cy}
        r={HIT_PX / 2}
        {...targetOf(m)}
        className="pointer-events-auto cursor-pointer fill-transparent"
      />
    ))}
  </svg>
);

/** The turrets' targets while they are drawn, and the name of the one tapped: nothing more. */
function Turrets({
  view,
  named,
  words,
}: {
  view: View;
  named: TurretName | null;
  words: SceneWords;
}) {
  const turrets = turretsAt(view.cam, view.size);
  if (!turrets) return null;
  const tapped = turrets.at.find((t) => t.name === named);
  return (
    <>
      {tapped && (
        <span
          data-turret-name=""
          className="pointer-events-none absolute -translate-x-1/2 bg-(--map-sheet) px-1 py-px text-xs font-semibold shadow-[inset_0_0_0_1px_var(--map-line)]"
          style={{ left: tapped.cx, top: tapped.cy + turrets.side / 2 + 2 }}
        >
          {words.a2.turrets[tapped.name]}
        </span>
      )}
      <svg className={SVG}>
        {turrets.at.map((t) => (
          <circle
            key={t.name}
            data-turret={t.name}
            cx={t.cx}
            cy={t.cy}
            r={Math.max(turrets.side / 2, 11)}
            className="pointer-events-auto cursor-pointer fill-transparent"
          />
        ))}
      </svg>
    </>
  );
}

/** A mark's plate is drawn only whole on the plot and clear of the chosen member's ring, so two bars never
 * read as one nor a cut plate as another band. */
const plateFits = (m: Marker, size: Size, chosen: Marker | undefined) => {
  const [x, y1, y2] = [3.2 * PX, ENGRAVED.foot * PX, 6.6 * PX];
  const whole = m.cx - x >= 0 && m.cx + x <= size.w && m.cy - y1 >= 0 && m.cy + y2 <= size.h;
  const clear =
    !chosen ||
    chosen === m ||
    Math.hypot(m.cx - chosen.cx, m.cy - chosen.cy) > (ENGRAVED.selected.reach + 6.6 + 2) * PX;
  return whole && clear;
};

export type Ctx = {
  data: SceneData;
  state: SceneState;
  view: View;
  marks: Marker[];
  isChosen: (m: Marker) => boolean;
};

const firstOf = (data: SceneData, m: Marker) => data.dots[m.members[0] as number] as SceneDot;
const shieldSeen = ({ data, state }: Ctx, d: SceneDot) =>
  state.layers.shields && data.shields && d.shield === "on";

/** Each mark's lines and where its tag goes; the other alliances' labels after them. */
export interface Tags {
  lines: string[][];
  boxes: (LabelBox | null)[];
  /** Other alliances on the plot with no room for even their tag: named in a line under the map. */
  unlabelled: SceneData["clusters"];
}

/** Each mark's lines and where its tag goes, the members' first, then the other alliances'. */
export function tagsOf(ctx: Ctx): Tags {
  const { data, state, view, marks, isChosen } = ctx;
  const { cam, size } = view;
  const to = projectIn(cam, size);
  const clusters = data.clusters.map((c) => ({ ...to(c.x, c.y), label: c.label, tag: c.tag }));
  const kindOf = (m: Marker) =>
    m.members.length > 1 ? "group" : shieldSeen(ctx, firstOf(data, m)) ? "shield" : "house";
  const sizes = { extent: ENGRAVED.extent, selected: ENGRAVED.selected };
  // Other alliances' labels are placed before the members' (after the chosen member's), and never dropped
  // (panel, round 2): an alliance's mark always says which it is.
  const lines = [
    ...clusters.map((c) => [c.label]),
    ...marks.map((m) =>
      m.members.length > 1 ? [] : linesOf(firstOf(data, m), data, state.layers),
    ),
  ];
  const places = [
    ...clusters.map((c) => placeOf(c, "cluster", false, PX, sizes)),
    ...marks.map((m) => placeOf(m, kindOf(m), isChosen(m), PX, sizes)),
  ];
  const { box, avoid } = labelRoom(cam, size);
  const wide = roomIn(box, PX, castleSide(cam) * ENGRAVED.castleSpan + 2 * PX, avoid, true);
  const text = textScale();
  const room = {
    ...wide,
    line: wide.line * text,
    // A name's tag holds about 8.6 of its 12 px letters' height before "…", as the prototype's.
    nameMax: (12 * 8.6 + TAG_PAD) * text,
    measure: (line: string) => measured(line, text) ?? (line.length * wide.letter + TAG_PAD) * text,
  };
  const chosen = marks.findIndex(isChosen);
  const castle = to(data.castle.x, data.castle.y);
  const first = chosen < 0 ? -1 : clusters.length + chosen;
  const n = clusters.length;
  // An alliance's label never covers a member's mark (labelsOf keeps every label off the other marks); one
  // with no room for "TAG · n" tries its tag alone, and one with no room for that is named under the map.
  let all = labelsOf(lines, places, castle, first, room);
  if (all.slice(0, n).some((b) => b === null)) {
    clusters.forEach((c, i) => void (all[i] === null && (lines[i] = [c.tag])));
    all = labelsOf(lines, places, castle, first, room);
  }
  const unlabelled = data.clusters.filter(
    (_, i) => all[i] === null && onPlot(clusters[i] as Point, size),
  );
  return {
    lines: [...lines.slice(n), ...lines.slice(0, n)],
    boxes: [...all.slice(n), ...all.slice(0, n)],
    unlabelled,
  };
}

/** Whether a mark's point is on the plot. */
export const onPlot = (m: { cx: number; cy: number }, size: Size) =>
  m.cx >= 0 && m.cx <= size.w && m.cy >= 0 && m.cy <= size.h;

/** Each member's ground up close, under the trail and the marks. */
function Grounds({ view, marks }: Pick<Ctx, "view" | "marks">) {
  const side = groundSide(view.cam);
  if (side === null) return null;
  return (
    <svg className={SVG}>
      {/* Only where its building can be on the plot, so no empty ground shows at the edge; never for a mark
          standing off the castle, away from its place. */}
      {marks.map(
        (m) =>
          m.members.length === 1 &&
          !m.place &&
          onPlot(m, view.size) && <Ground key={m.members[0]} x={m.cx} y={m.cy} side={side} />,
      )}
    </svg>
  );
}

/** A "+" of 7 px round a point, as path data. */
const plusAt = ({ cx, cy }: { cx: number; cy: number }) =>
  ["M", cx - 3.5, cy, "h7M", cx, cy - 3.5, "v7"].join(" ");

/** A callout from a ring to its place: a hairline and a "+" of 7 px. */
function Callout({
  from,
  to,
}: {
  from: { cx: number; cy: number };
  to: { cx: number; cy: number };
}) {
  return (
    <g data-leader="" className="stroke-ink" strokeWidth={1}>
      <line x1={from.cx} y1={from.cy} x2={to.cx} y2={to.cy} />
      <path d={plusAt(to)} strokeWidth={1.5} />
    </g>
  );
}

/** The other alliances and the marks, in pixels. */
function Marks(ctx: Ctx) {
  const { data, state, view, marks, isChosen } = ctx;
  const to = projectIn(view.cam, view.size);
  const chosen = marks.find(isChosen);
  const plates = state.layers.kills && data.hasGains;
  return (
    <svg className={SVG}>
      {/* A ring set off its place (beside the castle, or apart at the mud's edge): a solid hairline from
          the ring to a small "+" where its members are, a callout, never a route (panel, round 2). */}
      {marks.map((m) => m.place && <Callout key={`p${m.members[0]}`} from={m} to={m.place} />)}
      {marks.map((m) => {
        const one = m.members.length === 1;
        const d = firstOf(data, m);
        return (
          <g key={m.members[0]} transform={scaled(m)} data-mark="">
            {isChosen(m) && <ChosenRing />}
            {one && shieldSeen(ctx, d) && <Jar />}
            {one ? <Building /> : <Rings />}
            {one && plates && plateFits(m, view.size, chosen) && <Plate band={d.band} />}
          </g>
        );
      })}
      {/* Other alliances over the members' marks, so a building never hides one (panel, round 2). */}
      {data.clusters.map((c, i) => (
        <g key={i} transform={scaled(to(c.x, c.y))}>
          <Other />
        </g>
      ))}
    </svg>
  );
}

/** The groups' numbers, in HTML over their rings. */
const Counts = ({ marks }: { marks: Marker[] }) =>
  marks.map(
    (m) =>
      m.members.length > 1 && (
        <span
          key={m.members[0]}
          data-count=""
          className="pointer-events-none absolute -translate-1/2 text-[13px] leading-none font-semibold tabular-nums [text-shadow:0_0_2px_var(--map-sheet),0_0_2px_var(--map-sheet)]"
          style={{ left: m.cx, top: m.cy }}
        >
          {m.members.length}
        </span>
      ),
  );

/** Everything on the plot at the view, over the frame's sheet. */
export function Field(props: {
  ctx: Ctx;
  tags: Tags;
  words: SceneWords;
  follow?: Follow | undefined;
  named: TurretName | null;
}) {
  const { ctx, tags, words, follow, named } = props;
  const { data, view, marks } = ctx;
  const { lines, boxes } = tags;
  const away = castleAway(view.cam, view.size, data.castle);
  return (
    <>
      <Grounds view={view} marks={marks} />
      <FollowLayer
        follow={follow}
        at={data.readingIndex}
        to={projectIn(view.cam, view.size)}
        s={view.cam.s}
      />
      <Marks {...ctx} />
      <Counts marks={marks} />
      {boxes.map((box, n) => {
        const mark = marks[n];
        const on = mark ? { at: mark.members[0] as number, chosen: ctx.isChosen(mark) } : {};
        const share = box && { ...box, ...shareOf(box, view.size) };
        return share && <Label key={n} box={share} lines={lines[n] ?? []} tag {...on} />;
      })}
      <TrailTags follow={follow} at={data.readingIndex} to={projectIn(view.cam, view.size)} />
      {away && <CastleMark away={away} size={view.size} word={words.castle} />}
      <Turrets view={view} named={named} words={words} />
      <Targets marks={marks} />
    </>
  );
}
