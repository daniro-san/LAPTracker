"use client";

// A map plan's editor (issue 1029, D176): its name, the map (MapPlanMap.tsx) with "Add spots", "Add member"
// (issue 1113) and Expand
// (MapExpand.tsx, issue 1071: the map, its notice and the card over the whole window), the selected
// spot's card and every spot as text (MapPlanSpots.tsx, closed at first: the map names them), then Save, Export PNG and Delete. A plan started
// from members' places (issue 1092) says when those places were seen, and lists who got no spot, with why,
// until each is kept in a spot. "Other alliances" (issue 1093, on at first) shows their centres on the map
// and in the PNG; they never block a spot. Save names the
// version it started from (409: another officer saved first); a save the route can't read means the page is
// older than the planner (a tab left open over a deploy, issue 1135), and says to reload. Every control is 44 px or more and nothing is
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
import { Caret } from "./InsightsSets";
import type { Framed } from "./kvk-map-true-scale";
import type { SceneData } from "./kvk-map-view";
import { postPlan } from "./map-plan-client";
import {
  byNumber,
  GAPS_SHOWN,
  gapsOf,
  planStep,
  type PlanAction,
  type PlanState,
  type Spot,
} from "./map-plan-edit";
import { exportPng } from "./map-plan-png";
import { MapExpand } from "./MapExpand";
import { MapPlanMap } from "./MapPlanMap";
import { SpotCard, SpotList, type Member, type PlanWords } from "./MapPlanSpots";
import { RefusalLine, SIGNED_OUT } from "./SignedOut";

/** How the plan started from members' places, in words: the places' times, and who got no spot and why. */
type Start = { line: string; left: { uid: number; name: string; why: string }[] } | null;
/** The other alliances' centres and the line with their time. */
type Others = { clusters: SceneData["clusters"]; asOf: string } | null;

type Plan = {
  id: number;
  name: string;
  rev: number;
  spots: Spot[];
  /** The highest spot number the plan has given (issue 1135). */
  top: number;
  castle: { x: number; y: number };
};

/** A refused save's words. */
const ERRORS = {
  stale: "mapPlan.stale",
  invalid: "mapPlan.invalid",
  // The route reads the editor's own rules, so a save it can't read comes from a page older than the planner.
  bad_request: "mapPlan.outdated",
  failed: "mapPlan.failed",
} as const;
type Saving = "idle" | "saving" | "saved" | keyof typeof ERRORS | typeof SIGNED_OUT;

/** Save over the version the editor started from, and what the last save answered. */
function useSave(slug: string, plan: Plan) {
  const [saved, setSaved] = useState({
    rev: plan.rev,
    name: plan.name,
    spots: plan.spots,
    top: plan.top,
  });
  const [saving, setSaving] = useState<Saving>("idle");
  const save = async (name: string, spots: Spot[], top: number) => {
    setSaving("saving");
    const body = { action: "save", id: plan.id, rev: saved.rev, name, items: spots, top };
    const answer = await postPlan(slug, body);
    if ("rev" in answer && answer.rev) {
      setSaved({ rev: answer.rev, name, spots, top });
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
  const dirty =
    name !== saved.name ||
    state.top !== saved.top ||
    JSON.stringify(state.spots) !== JSON.stringify(saved.spots);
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
          data-write
          type="button"
          className={buttonClass()}
          disabled={saving === "saving" || name === "" || !dirty || refused > 0}
          onClick={() => void save(name, state.spots, state.top)}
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
  top: plan.top,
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

/** "Started from members' last known places, seen … to …", then "Not placed: Ana, Bo (on another server)"
 * for each reason, leaving out whoever is now kept in a spot. */
function StartLines({ start, spots, words: w }: { start: Start; spots: Spot[]; words: PlanWords }) {
  if (!start) return null;
  const kept = new Set(spots.map((s) => s.uid));
  const byWhy = new Map<string, string[]>();
  for (const l of start.left)
    if (!kept.has(l.uid)) byWhy.set(l.why, [...(byWhy.get(l.why) ?? []), l.name]);
  return (
    <div data-plan-start="" className="mt-3 text-body-sm">
      <p>{start.line}</p>
      {[...byWhy].map(([why, names]) => (
        <p key={why} data-plan-left="" className="mt-1 font-semibold">
          <bdi>{fill(w["mapPlan.left"], { names: names.join(", "), why })}</bdi>
        </p>
      ))}
      {byWhy.size > 0 && <p className="mt-1">{w["mapPlan.left.hint"]}</p>}
    </div>
  );
}

/** Spot numbers stay with their spots (issue 1118): where numbers are missing, which (the first GAPS_SHOWN,
 * then how many more: issue 1135), and Renumber, which closes the gaps in the same order. */
function Renumber(props: { state: PlanState; step: Dispatch<PlanAction>; words: PlanWords }) {
  const { words: w } = props;
  const gaps = gapsOf(props.state.spots, props.state.top);
  if (gaps.length === 0) return null;
  const shown = gaps.slice(0, GAPS_SHOWN).join(", ");
  const more = gaps.length - GAPS_SHOWN;
  const list = more > 0 ? fill(w["mapPlan.renumber.more"], { list: shown, n: more }) : shown;
  return (
    <div data-plan-gaps="" className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
      <p className="text-body-sm">{fill(w["mapPlan.renumber.gaps"], { list })}</p>
      <button
        data-write
        type="button"
        className={buttonClass("secondary")}
        onClick={() => props.step({ type: "renumber" })}
      >
        {w["mapPlan.renumber"]}
      </button>
    </div>
  );
}

/** The map, its notice and the selected spot's card: what Expand takes over the whole window (issue 1071). */
function PlanMapArea(props: {
  state: PlanState;
  step: Dispatch<PlanAction>;
  framed: Framed;
  numbers: number[];
  blocked: (Blocked | null)[];
  members: Member[];
  others: Others;
  showOthers: boolean;
  onOthers: (on: boolean) => void;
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
        others={
          props.others && {
            clusters: props.showOthers ? props.others.clusters : null,
            asOf: props.others.asOf,
            onToggle: props.onOthers,
          }
        }
        members={props.members}
        onAdding={(on) => step({ type: "adding", on })}
        onTap={(at, hit) => step({ type: "tap", at, hit })}
        onMove={(i, at) => step({ type: "move", i, x: at.x, y: at.y })}
        onPlace={(uid, at) => step({ type: "place", uid, at })}
      />
      <p role="status" className="min-h-lh text-body-sm font-semibold">
        {noticeOf(state, w) || (selected && w["mapPlan.dragHint"])}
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

/** Discord's attachments a message. */
const DISCORD_FILES = 10;

/** Export PNG: the plan as pictures to post in the game (map-plan-png.ts). */
function ExportPng(props: {
  plan: Plan;
  state: PlanState;
  refused: number;
  nameOf: (s: Spot) => string | undefined;
  words: PlanWords;
}) {
  const { plan, state, refused, words: w } = props;
  // Pictures the last export made: past Discord's 10 a message, the officer is told to split the post.
  const [made, setMade] = useState(0);
  const save = () => {
    const png = {
      title: `${state.name.trim()} · ${w.kind}`,
      spots: state.spots,
      castle: plan.castle,
      placeOf: (s: { x: number; y: number }) => fill(w["mapPlan.spots.item"], { x: s.x, y: s.y }),
      nameOf: props.nameOf,
      words: {
        free: w["mapPlan.spots.free"],
        part: w["mapPlan.png.part"],
        castle: w["mapPlan.png.castle"],
        far: w["mapPlan.png.far"],
        byName: w["mapPlan.png.byName"],
        index: w["mapPlan.png.index"],
        indexMany: w["mapPlan.png.indexMany"],
        axes: w["mapPlan.png.axes"],
        locator: w["mapPlan.png.locator"],
        otherAlphabets: w["mapPlan.png.otherAlphabets"],
        locale: w.map.frame.locale,
      },
    };
    setMade(exportPng(png, `map-plan-${plan.id}`));
  };
  return (
    <section className="mt-6">
      <button
        data-write
        type="button"
        className={buttonClass("secondary")}
        disabled={state.spots.length === 0 || refused > 0}
        onClick={save}
      >
        {w["mapPlan.export"]}
      </button>
      <RefusedLine refused={refused} words={w} locale={w.map.frame.locale} />
      <p className="mt-1 text-body-sm">{w["mapPlan.exportHint"]}</p>
      {made > DISCORD_FILES && (
        <p role="status" className="mt-1 text-body-sm font-semibold">
          {fill(w["mapPlan.png.many"], { n: made })}
        </p>
      )}
    </section>
  );
}

export function MapPlanEditor(props: {
  slug: string;
  plan: Plan;
  members: Member[];
  start: Start;
  others: Others;
  words: PlanWords;
}) {
  const { slug, plan, words: w } = props;
  const [showOthers, setShowOthers] = useState(true);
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
  const order = byNumber(state.spots);
  const numbers = state.spots.map((s) => s.n);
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
      <StartLines start={props.start} spots={state.spots} words={w} />
      <PlanMapArea
        {...{ state, step, framed, numbers, blocked, showOthers }}
        members={props.members}
        others={props.others}
        onOthers={setShowOthers}
        words={w}
      />
      {/* The map says the spots and names; the same as text stays one tap away (D68), closed at first, so a
          plan started from members' places never reads as a form full of names (issue 1113). */}
      <details data-plan-list="" className="group/set mt-6">
        <summary className="tint-button flex min-h-11 cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden">
          <h2 className="font-subhead">{`${w["mapPlan.spots.head"]} (${state.spots.length})`}</h2>
          <Caret />
        </summary>
        <SpotList
          {...{ order, names }}
          spots={state.spots}
          blocked={blocked}
          selected={state.selected}
          words={w}
          onSelect={(i) => step({ type: "select", i })}
        />
      </details>
      <Renumber state={state} step={step} words={w} />
      <SaveRow state={state} refused={refused} words={w} locale={w.map.frame.locale} save={save} />
      <ExportPng
        {...{ plan, state, refused }}
        nameOf={(s) => (s.uid === null ? undefined : names.get(s.uid))}
        words={w}
      />
      <PlanDelete slug={slug} id={plan.id} name={save.saved.name} words={w} />
    </div>
  );
}
