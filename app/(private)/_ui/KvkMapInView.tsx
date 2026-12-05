"use client";

// Under the desk's true-scale KvK map (issue 928): "In this view: N members", which lists what is on the plot
// as buttons (a member opens them, a group zooms in on it or lists it), and, while Fit leaves members out
// (D163 amendment 2026-11-30f), "Fit shows N of M members" with Show everyone. The plot is aria-hidden: this
// is its way for a keyboard and a screen reader.
import { useState } from "react";

import { useReadoutGo } from "@/app/_ui/charts/Readout";
import { fill, plural } from "@/lib/words";

import { fitOf, offPlot, sameView, type Size } from "./kvk-map-true-scale";
import type { Marker } from "./kvk-map-view";
import type { Props } from "./KvkMapControls";
import type { View } from "./useMapView";

const ROW = "border-t border-rule first:border-t-0";
const ACTION =
  "tint-button inline-flex min-h-11 items-center px-2 text-body-sm font-semibold text-plum";

type Parts = Pick<Props, "data" | "words" | "dispatch">;

/** One line of the list: a member, or a group with Zoom in and List. */
function Row({ data, words, dispatch, mark }: Parts & { mark: Marker }) {
  const go = useReadoutGo();
  const i = mark.members[0] as number;
  const d = data.dots[i];
  if (!d) return null;
  if (mark.members.length === 1)
    return (
      <li className={ROW}>
        <button
          type="button"
          className="tint-button flex min-h-11 w-full items-center justify-between gap-3 text-left font-semibold"
          onClick={() => {
            dispatch({ type: "pick", i });
            go(i);
          }}
        >
          <bdi translate="no">{d.name}</bdi>
          <span className="tabular-nums">{d.kills}</span>
        </button>
      </li>
    );
  const group = (list: boolean) => () => dispatch({ type: "group", members: mark.members, list });
  return (
    <li className={`${ROW} flex flex-wrap items-center`}>
      <span className="min-w-0 flex-1">{fill(words.a2.viewGroup, { n: mark.members.length })}</span>
      <button type="button" className={ACTION} onClick={group(false)}>
        {words.a2.viewZoom}
      </button>
      <button type="button" className={ACTION} onClick={group(true)}>
        {words.a2.viewList}
      </button>
    </li>
  );
}

/** "In this view: N members", and behind it the marks on the plot, groups first. */
export function InView(props: Parts & { marks: Marker[]; size: Size }) {
  const { words, marks, size } = props;
  const [open, setOpen] = useState(false);
  // The war room with no member shown counts nobody (D187).
  if (props.data.room && props.data.dots.length === 0) return null;
  const shown = marks.filter((m) => m.cx >= 0 && m.cx <= size.w && m.cy >= 0 && m.cy <= size.h);
  const n = shown.reduce((s, m) => s + m.members.length, 0);
  const order = (a: Marker, b: Marker) =>
    b.members.length - a.members.length || (a.members[0] ?? 0) - (b.members[0] ?? 0);
  return (
    <details data-in-view="" className="mt-1" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="tint-button flex min-h-11 cursor-pointer items-center font-semibold text-plum tabular-nums">
        {fill(plural(n, words.a2.view, words.locale), { n })}
      </summary>
      {open && (
        <ul className="text-body-sm">
          {[...shown].sort(order).map((m) => (
            <Row key={m.members[0]} {...props} mark={m} />
          ))}
        </ul>
      )}
    </details>
  );
}

/** "Fit shows 90 of 93 members…" while Fit leaves some out, with the way to frame them all. */
export function FitMost({ data, words, dispatch, view }: Parts & { view: View }) {
  const fit = fitOf(data, view.size);
  if (!sameView(view.cam, fit, view.size)) return null;
  const out = offPlot(data, fit, view.size).length;
  if (out === 0) return null;
  const all = data.dots.length;
  return (
    <p
      data-fit-most=""
      className="mt-1 flex flex-wrap items-center gap-x-2 text-body-sm tabular-nums"
    >
      {fill(words.a2.fitMost, { shown: all - out, all })}
      <button
        type="button"
        className="tint-button inline-flex min-h-11 items-center px-2 font-semibold text-plum underline"
        onClick={() => dispatch({ type: "all" })}
      >
        {words.a2.fitAll}
      </button>
    </p>
  );
}
