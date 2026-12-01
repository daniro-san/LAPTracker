"use client";

// /admin's "Where we fought" form (issue 941, D174): pick a scheduled event, set its side (a KvK only) and the
// server it was fought on, then Save. A blank stays blank: nothing is filled in from places or results. The
// press sends the PIN as x-edit-pin, as the KvK opponent form does (`usePress`), and refreshes the page.
import { useState } from "react";

import { buttonClass } from "@/lib/brand/components/Button";
import { chip } from "@/lib/brand/components/controls";
import { Notice } from "@/lib/brand/components/Notice";
import { copy } from "@/lib/copy";

import { usePress, type Press } from "./KvkForm";
import { Field, FIELD } from "./WorkspaceForm";

const t = copy.admin.fought;
const FOUGHT_POST = {
  url: "/api/admin/event-fought",
  errors: t.errors as Partial<Record<string, string>>,
  failed: t.errors.failed,
  saved: t.saved,
};

type Side = "attack" | "defence" | null;

export interface FoughtChoice {
  id: number;
  label: string;
  /** A KvK may have a side; an Origin of the Curse has the server only. */
  kvk: boolean;
  side: Side;
  server: number | null;
}

function Fields({ c, busy, press }: { c: FoughtChoice; busy: boolean; press: Press }) {
  const [side, setSide] = useState<Side>(c.side);
  const [server, setServer] = useState(String(c.server ?? ""));
  const save = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const typed = server.trim();
    press({
      event_id: c.id,
      side: c.kvk ? side : null,
      server: typed === "" ? null : Number(typed),
    });
  };
  return (
    <form onSubmit={save} className="grid gap-3 sm:max-w-md">
      {c.kvk ? (
        <fieldset>
          <legend className="font-semibold">{t.side}</legend>
          <ul className="mt-1 flex flex-wrap gap-2">
            {(["attack", "defence", null] as const).map((s) => (
              <li key={s ?? "none"}>
                <button
                  type="button"
                  aria-pressed={side === s}
                  className={chip(side === s)}
                  onClick={() => setSide(s)}
                >
                  {t.sides[s ?? "none"]}
                </button>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : (
        <p className="text-ink/80">{t.oocNoSide}</p>
      )}
      <Field label={t.server}>
        <input
          name="server"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={4}
          autoComplete="off"
          value={server}
          onChange={(e) => setServer(e.target.value)}
          className={FIELD}
        />
      </Field>
      <button type="submit" disabled={busy} className={buttonClass("secondary")}>
        {t.save}
      </button>
    </form>
  );
}

export function FoughtForm({ choices }: { choices: FoughtChoice[] }) {
  const [id, setId] = useState(choices[0]?.id ?? 0);
  const { busy, press, answer, clear, sheet } = usePress(FOUGHT_POST);
  const c = choices.find((x) => x.id === id) ?? choices[0];
  if (!c) return null;
  return (
    <div className="grid gap-4 text-body-sm">
      <Field label={t.event}>
        <select
          value={c.id}
          onChange={(e) => {
            setId(Number(e.target.value));
            clear();
          }}
          className={FIELD}
        >
          {choices.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
      </Field>
      {/* Reset by another event or a save, so the fields show what is stored. */}
      <Fields key={`${c.id}|${c.side}|${c.server}`} c={c} busy={busy} press={press} />
      {answer && <Notice tone={answer.ok ? "ok" : "fail"}>{answer.text}</Notice>}
      {sheet}
    </div>
  );
}
