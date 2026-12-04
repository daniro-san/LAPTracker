"use client";

// "Take back this save" on a saved Alliance Duel draft (issue 427, D123): a picture saved to the wrong day
// or week puts wrong points on members' cards, and only this takes them out. The shared delete asks first
// ("Keep it" before "Take back"), then "Points taken back." with Undo. Both buttons carry `data-write` (D181).
import { useState } from "react";

import { DeleteButton, UndoLine } from "./DeleteRecord";

/** Sends the take-back under its request id, or with `undo` takes it back: "ok", or the refusal's code. */
async function send(slug: string, draft: number, requestId: string, undo: boolean) {
  const res = await fetch(`/api/w/${slug}/shots/${draft}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "take_back", requestId, ...(undo && { undo }) }),
  }).catch(() => null);
  if (res?.ok) return "ok";
  const data = (await res?.json().catch(() => null)) as { code?: string } | null;
  // "gone" is the shared "not_found": someone else took the points back first.
  return data?.code === "gone" ? "not_found" : (data?.code ?? "failed");
}

export function DuelTakeBack(props: {
  slug: string;
  draft: number;
  /** "The points this picture saved for 12 members leave their cards …". */
  body: string;
  w: Record<string, string>;
}) {
  const { w } = props;
  /** Taken back since the page was read; with this officer's request id while Undo is offered. */
  const [taken, setTaken] = useState<{ requestId: string | null } | null>(null);
  const word = (key: string) => w[`shots.takeBack${key}`] ?? "";
  const undoId = taken?.requestId ?? null;
  // Someone else took them back first: nothing of this officer's to undo.
  if (taken && undoId === null) {
    return <p className="mt-3 text-body-sm font-semibold">{word(".taken")}</p>;
  }
  return (
    <div className="mt-2">
      {undoId !== null ? (
        <UndoLine
          done={word(".done")}
          undo={word(".undo")}
          failed={word(".undoFailed")}
          onUndo={async () => {
            const back = await send(props.slug, props.draft, undoId, true);
            if (back === "ok") setTaken(null);
            return back === "ok";
          }}
        />
      ) : (
        <DeleteButton
          id="duel-take-back"
          words={{
            label: word(""),
            ask: word(".ask"),
            confirm: word(".confirm"),
            deleting: word(".busy"),
            keep: word(".keep"),
            failed: word(".failed"),
          }}
          send={(requestId) => send(props.slug, props.draft, requestId, false)}
          onDeleted={(requestId) => setTaken({ requestId })}
        >
          <p className="mt-2">{props.body}</p>
        </DeleteButton>
      )}
    </div>
  );
}
