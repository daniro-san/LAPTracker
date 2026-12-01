"use client";

// A map plan's editor (issue 1029, D176): its name, the map (MapPlanMap.tsx) with "Add spots" and Expand
// (MapExpand.tsx, issue 1071: the map, its notice and the card over the whole window), the selected
// spot's card and every spot as text (MapPlanSpots.tsx), then Save, Export PNG and Delete. Save names the
// version it started from (409: another officer saved first). Every control is 44 px or more and nothing is
// hover-only. The editor is inside ph-no-capture: names and spots never reach analytics.
import { useRouter } from "next/navigation";
import { useMemo, useReducer, useState, type Dispatch } from "react";

import { MUD } from "@/config/kvk-map";
import { buttonClass } from "@/lib/brand/components/Button";
import {
  blockedSpots,
  PLAN_NAME_MAX,
  PLAN_SPOTS_MAX,
  type Blocked,
} from "@/lib/private/map-plan-rules";
import { fill, plural } from "@/lib/words";

import { Labeled, TextInput } from "./CalendarFields";
import { DeleteButton } from "./DeleteRecord";
import type { Framed } from "./kvk-map-true-scale";
import { postPlan } from "./map-plan-client";
import {
  planStep,
  readingOrder,
  type PlanAction,
  type PlanState,
  type Spot,
} from "./map-plan-edit";
import { exportPng } from "./map-plan-png";
import { MapExpand } from "./MapExpand";
import { MapPlanMap } from "./MapPlanMap";
import { SpotCard, SpotList, type Member, type PlanWords } from "./MapPlanSpots";
import { RefusalLine, SIGNED_OUT } from "./SignedOut";

type Plan = {
  id: number;
  name: string;
  rev: number;
  spots: Spot[];
  castle: { x: number; y: number };
};

/** A refused save's words. */
const ERRORS = {
  stale: "mapPlan.stale",
  invalid: "mapPlan.invalid",
  failed: "mapPlan.failed",
} as const;
type Saving = "idle" | "saving" | "saved" | keyof typeof ERRORS | typeof SIGNED_OUT;

/** Save over the version the editor started from, and what the last save answered. */
function useSave(slug: string, plan: Plan) {
  const [saved, setSaved] = useState({ rev: plan.rev, name: plan.name, spots: plan.spots });
  const [saving, setSaving] = useState<Saving>("idle");
  const save = async (name: string, spots: Spot[]) => {
    setSaving("saving");
    const body = { action: "save", id: plan.id, rev: saved.rev, name, items: spots };
    const answer = await postPlan(slug, body);
    if ("rev" in answer && answer.rev) {
      setSaved({ rev: answer.rev, name, spots });
      setSaving("saved");
    } else if (answer.code === SIGNED_OUT || answer.code in ERRORS) {
      setSaving(answer.code as Saving);
    } else setSaving("failed");
  };
  return { saved, saving, save };
}

/** "N spots break the game's placement rules": why Save and Export are off while a spot is blocked. */
function RefusedLine(props: { refused: number; words: PlanWords; locale: string }) {
  const { refused, words: w } = props;
  if (refused === 0) return null;
  const forms = { one: w["mapPlan.fix.one"], other: w["mapPlan.fix.other"] };
  return (
    <p data-plan-refused="" className="mt-2 border-l-4 border-seal pl-3 text-body-sm font-semibold">
      {fill(plural(refused, forms, props.locale), { n: refused })}
    </p>
  );
}

function SaveRow(props: {
  state: PlanState;
  /** Spots the game would refuse: none can be saved until they are moved. */
  refused: number;
  words: PlanWords;
  locale: string;
  save: ReturnType<typeof useSave>;
}) {
  const { state, refused, words: w } = props;
  const { saved, saving, save } = props.save;
  const name = state.name.trim();
  const dirty = name !== saved.name || JSON.stringify(state.spots) !== JSON.stringify(saved.spots);
  const refusal =
    saving === SIGNED_OUT
      ? SIGNED_OUT
      : saving in ERRORS
        ? w[ERRORS[saving as keyof typeof ERRORS]]
        : null;
  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          className={buttonClass()}
          disabled={saving === "saving" || name === "" || !dirty || refused > 0}
          onClick={() => void save(name, state.spots)}
        >
          {saving === "saving" ? w["mapPlan.saving"] : w["mapPlan.save"]}
        </button>
        <p role="status" className="text-body-sm font-semibold">
          {dirty ? w["mapPlan.unsaved"] : saving === "saved" ? w["mapPlan.saved"] : ""}
        </p>
      </div>
      <RefusedLine refused={refused} words={w} locale={props.locale} />
      {refusal && (
        <RefusalLine
          text={refusal}
          className="mt-2 border-l-4 border-seal pl-3 text-body-sm font-semibold"
        />
      )}
    </>
  );
}

function PlanDelete(props: { slug: string; id: number; name: string; words: PlanWords }) {
  const { slug, id, words: w } = props;
  const router = useRouter();
  return (
    <section className="mt-8 border-t border-rule pt-3">
      <DeleteButton
        id="map-plan-delete-ask"
        words={{
          label: w["mapPlan.delete"],
          ask: w["mapPlan.delete.ask"],
          confirm: w["mapPlan.delete.confirm"],
          deleting: w["mapPlan.delete.deleting"],
          keep: w["mapPlan.delete.keep"],
          failed: w["mapPlan.delete.failed"],
        }}
        send={async (requestId) => (await postPlan(slug, { action: "delete", id, requestId })).code}
        // The list replaces this page's own entry, so Back never lands on the deleted plan's 404.
        onDeleted={(requestId) =>
          router.replace(
            requestId ? `/w/${slug}/plans?deleted=${id}&undo=${requestId}` : `/w/${slug}/plans`,
          )
        }
      >
        <p className="mt-3 font-subhead break-words">
          <bdi>{props.name}</bdi>
        </p>
      </DeleteButton>
    </section>
  );
}

/** The editor's state as the plan opened: "Add spots" is on for an empty plan. */
const startOf = (plan: Plan): PlanState => ({
  name: plan.name,
  spots: plan.spots,
  keys: plan.spots.map((_, i) => i),
  selected: null,
  adding: plan.spots.length === 0,
  ghost: null,
  aims: 0,
  notice: null,
});

/** Why the last change was refused, in words: the game's reason, a full plan, or no free place near. */
const NOTICES = {
  spot: "mapPlan.notAllowed.spot",
  castle: "mapPlan.notAllowed.castle",
  city: "mapPlan.notAllowed.city",
  off: "mapPlan.notAllowed.off",
  noRoom: "mapPlan.noRoom",
} as const satisfies Record<Blocked | "noRoom", keyof PlanWords>;
const noticeOf = (state: PlanState, w: PlanWords) =>
  state.notice === "full"
    ? fill(w["mapPlan.full"], { n: PLAN_SPOTS_MAX })
    : state.notice && w[NOTICES[state.notice]];

/** The mud's corners: Fit frames the castle's surroundings even for an empty plan, never just the castle,
 * where no spot can go. */
const MUD_CORNERS = [
  { x: MUD.lo, y: MUD.lo },
  { x: MUD.hi, y: MUD.hi },
];

/** The map, its notice and the selected spot's card: what Expand takes over the whole window (issue 1071). */
function PlanMapArea(props: {
  state: PlanState;
  step: Dispatch<PlanAction>;
  framed: Framed;
  numbers: number[];
  blocked: (Blocked | null)[];
  members: Member[];
  words: PlanWords;
}) {
  const { state, step, numbers, blocked, words: w } = props;
  const selected = state.selected === null ? undefined : state.spots[state.selected];
  return (
    <MapExpand words={w.expand}>
      <MapPlanMap
        framed={props.framed}
        numbers={numbers}
        blocked={blocked}
        spots={state.spots}
        keys={state.keys}
        selected={state.selected}
        adding={state.adding}
        ghost={state.ghost}
        words={w.map}
        onAdding={(on) => step({ type: "adding", on })}
        onTap={(at, hit) => step({ type: "tap", at, hit })}
      />
      <p role="status" className="min-h-lh text-body-sm font-semibold">
        {noticeOf(state, w)}
      </p>
      {selected && (
        <SpotCard
          i={state.selected as number}
          spot={selected}
          spots={state.spots}
          {...{ numbers, step }}
          why={blocked[state.selected as number] ?? null}
          refusals={state.aims}
          members={props.members}
          words={w}
        />
      )}
    </MapExpand>
  );
}

export function MapPlanEditor(props: {
  slug: string;
  plan: Plan;
  members: Member[];
  words: PlanWords;
}) {
  const { slug, plan, words: w } = props;
  const [state, step] = useReducer(planStep, plan, startOf);
  const save = useSave(slug, plan);
  // Fit frames the plan as it opened, with the mud: a spot added later never moves the map under the officer's
  // finger.
  const [framed] = useState(() => ({
    castle: plan.castle,
    dots: [...plan.spots, ...MUD_CORNERS],
    clusters: [],
  }));
  const blocked = useMemo(() => blockedSpots(state.spots), [state.spots]);
  const refused = blocked.filter((b) => b !== null).length;
  const names = useMemo(() => new Map(props.members.map((m) => [m.uid, m.name])), [props.members]);
  const order = readingOrder(state.spots);
  const numbers: number[] = [];
  order.forEach((i, n) => (numbers[i] = n + 1));
  const who = (s: Spot) => (s.uid === null ? w["mapPlan.spots.free"] : (names.get(s.uid) ?? ""));
  const lineOf = (s: Spot) => `${fill(w["mapPlan.spots.item"], { x: s.x, y: s.y })} · ${who(s)}`;
  return (
    <div className="ph-no-capture">
      <Labeled id="map-plan-name" label={w["mapPlan.name"]}>
        <TextInput
          id="map-plan-name"
          value={state.name}
          maxLength={PLAN_NAME_MAX}
          onChange={(e) => step({ type: "name", name: e.target.value })}
        />
      </Labeled>
      <p className="mt-2 text-body-sm">{`${w["mapPlan.kind"]}: ${w.kind}`}</p>
      <p className="mt-3 text-body-sm">{w["mapPlan.addHint"]}</p>
      <p className="mt-1 text-body-sm">{w["mapPlan.rules"]}</p>
      <PlanMapArea
        {...{ state, step, framed, numbers, blocked }}
        members={props.members}
        words={w}
      />
      <h2 className="mt-6 font-subhead">{`${w["mapPlan.spots.head"]} (${state.spots.length})`}</h2>
      <SpotList
        {...{ order, names }}
        spots={state.spots}
        blocked={blocked}
        selected={state.selected}
        words={w}
        onSelect={(i) => step({ type: "select", i })}
      />
      <SaveRow state={state} refused={refused} words={w} locale={w.map.frame.locale} save={save} />
      <section className="mt-6">
        <button
          type="button"
          className={buttonClass("secondary")}
          disabled={state.spots.length === 0 || refused > 0}
          onClick={() => {
            const title = `${state.name.trim()} · ${w.kind}`;
            const png = { title, spots: state.spots, castle: plan.castle, lineOf };
            exportPng(png, `map-plan-${plan.id}`);
          }}
        >
          {w["mapPlan.export"]}
        </button>
        <RefusedLine refused={refused} words={w} locale={w.map.frame.locale} />
        <p className="mt-1 text-body-sm">{w["mapPlan.exportHint"]}</p>
      </section>
      <PlanDelete slug={slug} id={plan.id} name={save.saved.name} words={w} />
    </div>
  );
}
