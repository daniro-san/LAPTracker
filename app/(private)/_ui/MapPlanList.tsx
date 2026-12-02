"use client";

// The map plans page's two writes (issue 1029, D176): "New plan" (a name, a type and how it starts: empty, or
// from members' current places, issue 1092; one request id per open form, so a double tap makes one plan,
// D100), which opens the new plan; when the places' server can't be picked by the rule (issue 1099), the
// officer chooses it here, never guessed; and after a delete, "Plan deleted."
// with Undo (D123), which opens the plan again.
import { useRouter } from "next/navigation";
import { useState } from "react";

import { buttonClass } from "@/lib/brand/components/Button";
import { chip } from "@/lib/brand/components/controls";
import type { MapPlanWords } from "@/lib/private/dictionary.map-plan";
import { MAP_PLAN_KINDS, MAP_PLAN_STARTS, PLAN_NAME_MAX } from "@/lib/private/map-plan-rules";
import { fill } from "@/lib/words";

import { Labeled, TextInput } from "./CalendarFields";
import { UndoLine } from "./DeleteRecord";
import { postPlan } from "./map-plan-client";
import { newRequestId } from "./request-id";
import { RefusalLine, SIGNED_OUT } from "./SignedOut";

/** One choice of the form as pressed chips: the plan's type, or how it starts. */
function Choice<K extends string>(props: {
  legend: string;
  options: readonly (readonly [K, string])[];
  value: K;
  onChange: (k: K) => void;
}) {
  return (
    <fieldset className="mt-4">
      <legend className="text-body-sm font-semibold">{props.legend}</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {props.options.map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={props.value === k}
            className={chip(props.value === k)}
            onClick={() => props.onChange(k)}
          >
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** The servers to copy when the rule picks none (issue 1099): one button per tied server with its members,
 * or, when no place names a server, one to start anyway with everyone listed. */
function ServerChoice(props: {
  choose: { server: number; members: number }[];
  disabled: boolean;
  words: MapPlanWords;
  onPick: (server: number | "none") => void;
}) {
  const { choose, words: w } = props;
  return (
    <div data-plan-server="" className="mt-4 border-l-4 border-seal pl-3 text-body-sm">
      <p className="font-semibold">
        {choose.length > 0 ? w["mapPlan.server.tie"] : w["mapPlan.server.unnamed"]}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {(choose.length > 0 ? choose : [null]).map((o) => (
          <button
            data-write
            key={o?.server ?? "none"}
            type="button"
            className={buttonClass("primary")}
            disabled={props.disabled}
            onClick={() => props.onPick(o?.server ?? "none")}
          >
            {o
              ? fill(w["mapPlan.server.option"], { server: o.server, n: o.members })
              : w["mapPlan.server.startAnyway"]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function MapPlanNew({ slug, words: w }: { slug: string; words: MapPlanWords }) {
  const router = useRouter();
  const [requestId] = useState(newRequestId);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<(typeof MAP_PLAN_KINDS)[number]>("day");
  const [from, setFrom] = useState<(typeof MAP_PLAN_STARTS)[number]>("empty");
  const [state, setState] = useState<"idle" | "busy" | "failed" | typeof SIGNED_OUT>("idle");
  const [choose, setChoose] = useState<{ server: number; members: number }[] | null>(null);
  const create = async (server?: number | "none") => {
    setState("busy");
    const answer = await postPlan(slug, {
      action: "create",
      requestId,
      kind,
      name: name.trim(),
      from,
      ...(server !== undefined && { server }),
    });
    if (answer.code === "ok" && "id" in answer && answer.id !== undefined)
      router.push(`/w/${slug}/plans/${answer.id}`);
    else if (answer.code === "ok" && "choose" in answer && answer.choose) {
      setChoose(answer.choose);
      setState("idle");
    } else setState(answer.code === SIGNED_OUT ? SIGNED_OUT : "failed");
  };
  const busy = state === "busy" || name.trim() === "";
  return (
    <section aria-labelledby="map-plan-new" className="mt-6 border-t border-rule pt-3">
      <h2 id="map-plan-new" className="font-subhead">
        {w["mapPlan.new.head"]}
      </h2>
      <Labeled id="map-plan-new-name" label={w["mapPlan.name"]}>
        <TextInput
          id="map-plan-new-name"
          value={name}
          maxLength={PLAN_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
        />
      </Labeled>
      <Choice
        legend={w["mapPlan.kind"]}
        options={MAP_PLAN_KINDS.map((k) => [k, w[`mapPlan.kind.${k}`]] as const)}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setChoose(null);
        }}
      />
      <Choice
        legend={w["mapPlan.start"]}
        options={MAP_PLAN_STARTS.map((k) => [k, w[`mapPlan.start.${k}`]] as const)}
        value={from}
        onChange={(k) => {
          setFrom(k);
          setChoose(null);
        }}
      />
      {from === "places" && <p className="mt-2 text-body-sm">{w["mapPlan.start.placesHint"]}</p>}
      {from === "places" && choose ? (
        <ServerChoice choose={choose} disabled={busy} words={w} onPick={(k) => void create(k)} />
      ) : (
        <button
          data-write
          type="button"
          className={buttonClass("primary", "mt-4")}
          disabled={busy}
          onClick={() => void create()}
        >
          {state === "busy" ? w["mapPlan.new.creating"] : w["mapPlan.new.create"]}
        </button>
      )}
      {(state === "failed" || state === SIGNED_OUT) && (
        <RefusalLine
          text={state === SIGNED_OUT ? SIGNED_OUT : w["mapPlan.new.failed"]}
          className="mt-2 border-l-4 border-seal pl-3 text-body-sm font-semibold"
        />
      )}
    </section>
  );
}

/** "Plan deleted." with Undo, after the editor's delete. */
export function MapPlanDeleted(props: {
  slug: string;
  id: number;
  requestId: string;
  words: MapPlanWords;
}) {
  const { slug, id, requestId, words: w } = props;
  const router = useRouter();
  const undo = async () => {
    if ((await postPlan(slug, { action: "undo", id, requestId })).code !== "ok") return false;
    router.replace(`/w/${slug}/plans/${id}`);
    return true;
  };
  return (
    <UndoLine
      done={w["mapPlan.deleted"]}
      undo={w["mapPlan.undo"]}
      failed={w["mapPlan.undoFailed"]}
      onUndo={undo}
    />
  );
}
