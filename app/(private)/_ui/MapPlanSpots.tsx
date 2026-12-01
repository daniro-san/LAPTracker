"use client";

// The map plan editor's spots (issue 1029, D176): the selected spot's card (X and Y, a one-tile nudge each way,
// who it is kept for, "next to it" on the nearest free tile, Remove) and every spot as text in reading order,
// each a 44 px button that selects it: the map's content as real text (D68). A spot the game would refuse
// (issue 1076) says why, in the card and the list. A member already kept in another spot shows that spot's
// number in the picker; picking them moves them here.
import type { Dispatch } from "react";

import { buttonClass } from "@/lib/brand/components/Button";
import { chip, FIELD } from "@/lib/brand/components/controls";
import type { MapPlanWords } from "@/lib/private/dictionary.map-plan";
import type { Blocked } from "@/lib/private/map-plan-rules";
import { fill } from "@/lib/words";

import type { PlanAction, Spot } from "./map-plan-edit";
import type { ExpandWords } from "./MapExpand";
import type { PlanMapWords } from "./MapPlanMap";

export type PlanWords = MapPlanWords & { map: PlanMapWords; kind: string; expand: ExpandWords };
export type Member = { uid: number; name: string };

const LINK =
  "inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4";

/** A coordinate field: what is typed counts on Enter or when the field is left, and only when it changed (an
 * unchanged field left after a refusal keeps the refusal's line). `refusals` counts the editor's refusals: on
 * each one the field shows the spot's real coordinate again, never the refused one. */
function Coordinate(props: {
  id: string;
  label: string;
  value: number;
  refusals: number;
  onSet: (n: number) => void;
}) {
  const commit = (text: string) => {
    const n = Number(text);
    if (Number.isInteger(n) && n !== props.value) props.onSet(n);
  };
  return (
    <label htmlFor={props.id} className="block w-24 text-body-sm font-semibold">
      {props.label}
      <input
        id={props.id}
        key={`${props.value}:${props.refusals}`}
        defaultValue={props.value}
        inputMode="numeric"
        className={`${FIELD} mt-1 tabular-nums`}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && commit(e.currentTarget.value)}
      />
    </label>
  );
}

const NUDGES = [
  ["mapPlan.spot.left", "←", -1, 0],
  ["mapPlan.spot.up", "↑", 0, 1],
  ["mapPlan.spot.down", "↓", 0, -1],
  ["mapPlan.spot.right", "→", 1, 0],
] as const;

type CardProps = {
  i: number;
  spot: Spot;
  spots: Spot[];
  members: Member[];
  numbers: number[];
  /** Why the game would refuse this spot where it is, or null. */
  why: Blocked | null;
  /** How many places the editor has refused so far (the aimed footprint's count). */
  refusals: number;
  words: PlanWords;
  step: Dispatch<PlanAction>;
};

/** Where the spot is: X, Y and the four nudges. */
function Place({ i, spot, refusals, words: w, step }: CardProps) {
  return (
    <div className="mt-2 flex flex-wrap items-end gap-2">
      <Coordinate
        id="map-plan-x"
        label={w["mapPlan.spot.x"]}
        value={spot.x}
        refusals={refusals}
        onSet={(x) => step({ type: "move", i, x, y: spot.y })}
      />
      <Coordinate
        id="map-plan-y"
        label={w["mapPlan.spot.y"]}
        value={spot.y}
        refusals={refusals}
        onSet={(y) => step({ type: "move", i, x: spot.x, y })}
      />
      {NUDGES.map(([key, arrow, dx, dy]) => (
        <button
          key={key}
          type="button"
          className={`${chip()} min-w-11 justify-center`}
          aria-label={w[key]}
          onClick={() => step({ type: "move", i, x: spot.x + dx, y: spot.y + dy })}
        >
          <span aria-hidden="true">{arrow}</span>
        </button>
      ))}
    </div>
  );
}

/** Who the spot is kept for: "Free spot" or a member of the newest roster. */
function KeptFor({ i, spot, spots, members, numbers, words: w, step }: CardProps) {
  const keptAt = new Map(spots.flatMap((s, j) => (s.uid === null ? [] : [[s.uid, j] as const])));
  return (
    <>
      <label htmlFor="map-plan-member" className="mt-3 block text-body-sm font-semibold">
        {w["mapPlan.spot.member"]}
      </label>
      <select
        id="map-plan-member"
        className={`${FIELD} mt-1`}
        value={spot.uid ?? ""}
        onChange={(e) =>
          step({ type: "keep", i, uid: e.target.value ? Number(e.target.value) : null })
        }
      >
        <option value="">{w["mapPlan.spot.free"]}</option>
        {members.map((m) => {
          const at = keptAt.get(m.uid);
          return (
            <option key={m.uid} value={m.uid} translate="no">
              {at === undefined || at === i ? m.name : `${m.name} (${numbers[at]})`}
            </option>
          );
        })}
      </select>
    </>
  );
}

export function SpotCard(props: CardProps) {
  const { i, spot, words: w, step } = props;
  return (
    <section aria-labelledby="map-plan-spot" className="mt-3 border-l-4 border-plum pl-3">
      <h2 id="map-plan-spot" className="font-subhead">
        {`${props.numbers[i]}. ${fill(w["mapPlan.spot.head"], { x: spot.x, y: spot.y })}`}
      </h2>
      {props.why && (
        <p className="mt-1 text-body-sm font-semibold text-seal">
          {w[`mapPlan.notAllowed.${props.why}`]}
        </p>
      )}
      <Place {...props} />
      <KeptFor {...props} />
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
        <button
          type="button"
          className={buttonClass("secondary")}
          onClick={() => step({ type: "next", i })}
        >
          {w["mapPlan.spot.next"]}
        </button>
        <button type="button" className={LINK} onClick={() => step({ type: "remove", i })}>
          {w["mapPlan.spot.remove"]}
        </button>
      </p>
    </section>
  );
}

/** Every spot as text, in reading order; a tap selects it. */
export function SpotList(props: {
  spots: Spot[];
  blocked: (Blocked | null)[];
  order: number[];
  names: Map<number, string>;
  selected: number | null;
  words: PlanWords;
  onSelect: (i: number) => void;
}) {
  const { words: w } = props;
  if (props.spots.length === 0)
    return <p className="mt-2 text-body-sm">{w["mapPlan.spots.none"]}</p>;
  return (
    <ol className="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
      {props.order.map((i, n) => {
        const s = props.spots[i] as Spot;
        const who = s.uid === null ? w["mapPlan.spots.free"] : (props.names.get(s.uid) ?? "");
        const why = props.blocked[i];
        return (
          <li key={i}>
            <button
              type="button"
              aria-pressed={props.selected === i}
              className={`${chip(props.selected === i)} w-full justify-start tabular-nums`}
              onClick={() => props.onSelect(i)}
            >
              {`${n + 1}. ${fill(w["mapPlan.spots.item"], { x: s.x, y: s.y })} · `}
              <span translate="no">{who}</span>
              {why && <span className="ms-1 text-seal">{`· ${w[`mapPlan.why.${why}`]}`}</span>}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
