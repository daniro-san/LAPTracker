"use client";

// "Who can open the desk"'s list (D181) and the R5's Remove on it (issue 621), on the shared delete
// (DeleteRecord, D123): Remove asks first ("Keep access" is the main button), ends the person's access under
// the question's request id, and the list then says so with Undo for a short while. Both buttons carry
// `data-write`, and the server refuses anyone but the R5.
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Tag } from "@/lib/brand/components/Tag";
import { isolate } from "@/lib/copy";
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import { fill } from "@/lib/words";

import { DeleteButton, UndoLine } from "./DeleteRecord";
import { SIGNED_OUT } from "./SignedOut";

/** One person as the card shows them; `until` already in words. */
export interface DeskAccessRow {
  id: number;
  name: string | null;
  officer: boolean;
  until: string | null;
  /** The R5 may remove this entry. */
  removable: boolean;
}

/** POST to the desk-access route: "ok", SIGNED_OUT, "not_found" or "failed" (not_r5, self and the rest). */
async function send(slug: string, body: object): Promise<string> {
  const res = await fetch(`/api/w/${slug}/desk-access`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const answer = (await res?.json().catch(() => null)) as { code?: string } | null | undefined;
  if (res?.ok) return "ok";
  if (res?.status === 401) return SIGNED_OUT;
  return answer?.code === "not_found" ? "not_found" : "failed";
}

export function DeskAccessList(props: {
  rows: DeskAccessRow[];
  slug: string;
  t: WorkspaceDictionary;
}) {
  const { t } = props;
  const router = useRouter();
  const [removed, setRemoved] = useState<{ id: number; name: string; requestId: string } | null>(
    null,
  );
  const undo = async () => {
    if (!removed) return false;
    const body = { user: removed.id, requestId: removed.requestId, undo: true };
    if ((await send(props.slug, body)) !== "ok") return false;
    setRemoved(null);
    router.refresh();
    return true;
  };
  return (
    <>
      <ul className="mt-2 grid divide-y divide-ink/15">
        {props.rows.map((p) => {
          const name = isolate(p.name ?? "—");
          return (
            <li key={p.id} className="flex min-h-11 flex-wrap items-center gap-x-3 py-1">
              <bdi translate="no" className="font-semibold">
                {p.name ?? "—"}
              </bdi>
              <Tag tone={p.officer ? "neutral" : "progress"}>
                {t[p.officer ? "access.officer" : "access.readOnly"]}
              </Tag>
              {!p.removable && p.until && (
                <span className="text-body-sm text-ink/75">{p.until}</span>
              )}
              {p.removable && (
                // Below 640 px a second line: the end on the left, Remove on the right, under its person.
                <span className="flex basis-full items-center justify-between gap-x-3 sm:flex-1 sm:basis-auto">
                  <span className="text-body-sm text-ink/75">{p.until}</span>
                  <DeleteButton
                    id={`desk-access-ask-${p.id}`}
                    ariaLabel={fill(t["access.removeName"], { name })}
                    words={{
                      label: t["access.remove"],
                      ask: fill(t["access.removeAsk"], { name }),
                      confirm: t["access.remove"],
                      deleting: t["access.removing"],
                      keep: t["access.keep"],
                      failed: t["access.failed"],
                    }}
                    send={(requestId) => send(props.slug, { user: p.id, requestId })}
                    onDeleted={(requestId) => {
                      setRemoved(requestId ? { id: p.id, name: p.name ?? "—", requestId } : null);
                      router.refresh();
                    }}
                  >
                    <p className="text-body-sm">{t["access.removeBody"]}</p>
                  </DeleteButton>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {removed && (
        <UndoLine
          key={removed.requestId}
          done={fill(t["access.removed"], { name: isolate(removed.name) })}
          undo={t["access.undo"]}
          failed={fill(t["access.undoFailed"], { name: isolate(removed.name) })}
          onUndo={undo}
        />
      )}
    </>
  );
}
