"use client";

// The map plans page's two writes (issue 1029, D176): "New plan" (a name and a type, one request id per open
// form, so a double tap makes one plan, D100), which opens the new plan; and after a delete, "Plan deleted."
// with Undo (D123), which opens the plan again.
import { useRouter } from "next/navigation";
import { useState } from "react";

import { buttonClass } from "@/lib/brand/components/Button";
import { chip } from "@/lib/brand/components/controls";
import type { MapPlanWords } from "@/lib/private/dictionary.map-plan";
import { MAP_PLAN_KINDS, PLAN_NAME_MAX } from "@/lib/private/map-plan-rules";

import { Labeled, TextInput } from "./CalendarFields";
import { UndoLine } from "./DeleteRecord";
import { postPlan } from "./map-plan-client";
import { newRequestId } from "./request-id";
import { RefusalLine, SIGNED_OUT } from "./SignedOut";

export function MapPlanNew({ slug, words: w }: { slug: string; words: MapPlanWords }) {
  const router = useRouter();
  const [requestId] = useState(newRequestId);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<(typeof MAP_PLAN_KINDS)[number]>("day");
  const [state, setState] = useState<"idle" | "busy" | "failed" | typeof SIGNED_OUT>("idle");
  const create = async () => {
    setState("busy");
    const answer = await postPlan(slug, { action: "create", requestId, kind, name: name.trim() });
    if (answer.code === "ok" && "id" in answer) router.push(`/w/${slug}/plans/${answer.id}`);
    else setState(answer.code === SIGNED_OUT ? SIGNED_OUT : "failed");
  };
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
      <fieldset className="mt-4">
        <legend className="text-body-sm font-semibold">{w["mapPlan.kind"]}</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {MAP_PLAN_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              className={chip(kind === k)}
              onClick={() => setKind(k)}
            >
              {w[`mapPlan.kind.${k}`]}
            </button>
          ))}
        </div>
      </fieldset>
      <button
        type="button"
        className={buttonClass("primary", "mt-4")}
        disabled={state === "busy" || name.trim() === ""}
        onClick={() => void create()}
      >
        {state === "busy" ? w["mapPlan.new.creating"] : w["mapPlan.new.create"]}
      </button>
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
