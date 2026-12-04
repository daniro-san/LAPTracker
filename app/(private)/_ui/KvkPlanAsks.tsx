"use client";

// A KvK plan role's asks (issue 831, D161 amended): the members who said "I'm in" from their own page,
// "Aster Vale (asked)", each with Confirm and Decline. Off while the plan has unsaved changes, with the
// reason under the list, so an answer never drops an officer's edits. Decline sits at the row's far end and
// is the shared delete (D123, issue 427): it asks first, "Keep it" before Decline, then "Declined …'s ask."
// with Undo under the list. Never in replay (ph-no-capture).
import { useRouter } from "next/navigation";
import { useState } from "react";

import { buttonClass } from "@/lib/brand/components/Button";
import type { KvkPlanWords } from "@/lib/private/dictionary.kvk-plan";
import { fill } from "@/lib/words";

import { DeleteButton, UndoLine } from "./DeleteRecord";

export type Ask = { role: string; uid: number; name: string };

/** Sends a Decline under its request id, or with `undo` takes it back: "ok", or the refusal's code. */
export type Decline = (
  role: string,
  uid: number,
  requestId: string,
  undo: boolean,
) => Promise<string>;

const LINK =
  "inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4";

/** One ask: the name, Confirm, and Decline at the row's far end, so a thumb on Confirm never lands on it. */
function AskRow(props: {
  ask: Ask;
  roleKey: number;
  words: KvkPlanWords;
  onConfirm: ((role: string, uid: number) => void) | null;
  decline: Decline;
  onDeclined: (requestId: string | null) => void;
}) {
  const { ask: a, words } = props;
  const role = a.role;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
      <span translate="no" className="font-semibold">
        {fill(words["kvkPlan.asked"], { name: a.name })}
      </span>
      <button
        data-write
        type="button"
        disabled={!props.onConfirm}
        aria-label={fill(words["kvkPlan.confirmOf"], { name: a.name, role })}
        onClick={() => props.onConfirm?.(role, a.uid)}
        className={buttonClass("secondary")}
      >
        {words["kvkPlan.confirm"]}
      </button>
      <span className="ml-auto">
        <DeleteButton
          id={`kvk-decline-${props.roleKey}-${a.uid}`}
          words={{
            label: words["kvkPlan.decline"],
            ask: fill(words["kvkPlan.declineAsk"], { name: a.name, role }),
            confirm: words["kvkPlan.decline"],
            deleting: words["kvkPlan.declining"],
            keep: words["kvkPlan.keep"],
            failed: words["kvkPlan.answerFailed"],
          }}
          ariaLabel={fill(words["kvkPlan.declineOf"], { name: a.name, role })}
          className={LINK}
          disabled={!props.onConfirm}
          send={(requestId) => props.decline(role, a.uid, requestId, false)}
          onDeleted={props.onDeclined}
        >
          <p className="mt-2">{words["kvkPlan.declineBody"]}</p>
        </DeleteButton>
      </span>
    </li>
  );
}

export function Asks(props: {
  role: string;
  /** The role's key on the page: its asks' questions are named by it. */
  roleKey: number;
  asks: Ask[];
  words: KvkPlanWords;
  /** Unsaved changes: the buttons are off and the line says why. */
  dirty: boolean;
  /** Null while the plan has unsaved changes or a request runs. */
  onConfirm: ((role: string, uid: number) => void) | null;
  decline: Decline;
}) {
  const { words, role } = props;
  const router = useRouter();
  /** The officer's last Decline here, while its Undo is offered. */
  const [declined, setDeclined] = useState<{ uid: number; name: string; requestId: string } | null>(
    null,
  );
  if (props.asks.length === 0 && !declined) return null;
  return (
    <>
      <ul className="ph-no-capture mt-2">
        {props.asks.map((a) => (
          <AskRow
            key={a.uid}
            ask={a}
            roleKey={props.roleKey}
            words={words}
            onConfirm={props.onConfirm}
            decline={props.decline}
            onDeclined={(requestId) => {
              if (requestId) setDeclined({ uid: a.uid, name: a.name, requestId });
              router.refresh();
            }}
          />
        ))}
      </ul>
      {declined && (
        // The line names the member: never in replay either.
        <div className="ph-no-capture">
          <UndoLine
            key={declined.requestId}
            done={fill(words["kvkPlan.declined"], { name: declined.name })}
            undo={words["kvkPlan.undo"]}
            failed={words["kvkPlan.undoFailed"]}
            onUndo={async () => {
              const back = await props.decline(role, declined.uid, declined.requestId, true);
              if (back !== "ok") return false;
              setDeclined(null);
              router.refresh();
              return true;
            }}
          />
        </div>
      )}
      {props.dirty && (
        <p className="mt-1 text-body-sm font-semibold">{words["kvkPlan.answerSaveFirst"]}</p>
      )}
    </>
  );
}
