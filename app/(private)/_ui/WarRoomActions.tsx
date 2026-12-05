"use client";

// The war room's writes (issue 1029, D187): one tap (accept, decline, leave, vote, take a city off the plan)
// or a pick and a tap (start a room with a first invite, invite into a room, plan a city). Each posts to the war room route and then reads the
// page again, or opens the new room; a refusal says why in one line. Every rule is checked on the server; the
// browser only sends the officer's choice. A read-only seat sees none of these (`data-write`).
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { buttonClass } from "@/lib/brand/components/Button";
import { FIELD } from "@/lib/brand/components/controls";

import { AskSheet } from "./AskSheet";
import { newRequestId } from "./request-id";
import { RefusalLine, SIGNED_OUT } from "./SignedOut";

/** The refusal lines, by the route's codes; `failed` for anything else. */
export type WarRoomErrors = Record<"failed" | "full" | "taken" | "two" | "gone", string>;

const CODES: Record<string, keyof WarRoomErrors> = {
  not_found: "gone",
  invalid: "gone",
  full: "full",
  taken: "taken",
  two: "two",
};

/** Posts one write; its answer (a new room's id, whether a vote removed), or the line to show. */
async function post(
  slug: string,
  body: object,
  errors: WarRoomErrors,
): Promise<{ room?: number; removed?: boolean } | string> {
  try {
    const res = await fetch(`/api/w/${slug}/war-room`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = ((await res.json().catch(() => ({}))) ?? {}) as {
      code?: string;
      room?: number;
      removed?: boolean;
    };
    if (res.ok) return json;
    if (json.code === SIGNED_OUT) return SIGNED_OUT;
    return errors[CODES[json.code ?? ""] ?? "failed"];
  } catch {
    return errors.failed;
  }
}

/**
 * One write and its state: busy while sent; then a new room opens, `after` opens, or the page reads again
 * (with `removed`, the line after a vote that removed an alliance).
 */
function useWrite(slug: string, errors: WarRoomErrors, removed?: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  /** Whether it went through. */
  const send = async (body: object, after?: string): Promise<boolean> => {
    setBusy(true);
    setNote(null);
    const answer = await post(slug, body, errors);
    if (typeof answer === "string") {
      setNote({ ok: false, text: answer });
      setBusy(false);
      return false;
    }
    if (answer.room !== undefined || after) {
      router.push(answer.room === undefined ? (after ?? "") : `/w/${slug}/war-room/${answer.room}`);
      return true;
    }
    if (answer.removed && removed) setNote({ ok: true, text: removed });
    setBusy(false);
    router.refresh();
    return true;
  };
  return { busy, note, send };
}

function Note({ note }: { note: { ok: boolean; text: string } | null }) {
  if (!note) return null;
  return note.ok ? (
    <p role="status" className="mt-2 font-semibold">
      {note.text}
    </p>
  ) : (
    <RefusalLine text={note.text} className="mt-2 font-semibold text-seal" />
  );
}

/**
 * Resolves once a closed sheet's history entry is gone: the sheet steps back off it (sheet-close.ts), and a
 * page opened before that back would be undone by it. The time limit covers a browser that sends no popstate.
 */
const sheetGone = () =>
  new Promise<void>((done) => {
    window.addEventListener("popstate", () => done(), { once: true });
    setTimeout(done, 500);
  });

type WarRoomButton = {
  label: string;
  body: object;
  primary?: boolean;
  /** The page to open once it went through (the room after Accept, the list after Leave). */
  after?: string;
  /** Asked first in the shared AskSheet, for a write that cannot be taken back (Leave, Decline, a vote):
   * DESIGN.md, nothing goes on one tap. "Not now" is the main answer and has the focus. */
  ask?: string;
};

/** Buttons side by side that each send one body: Accept and Decline, Leave, a vote. */
export function WarRoomButtons(props: {
  slug: string;
  buttons: WarRoomButton[];
  errors: WarRoomErrors;
  /** "Not now", under a question. */
  notNow: string;
  /** The line after a vote that removed an alliance. */
  removed?: string;
}) {
  const { busy, note, send } = useWrite(props.slug, props.errors, props.removed);
  const [asking, setAsking] = useState<WarRoomButton | null>(null);
  const askId = useId();
  return (
    <div data-write>
      <div className="flex flex-wrap gap-2">
        {props.buttons.map((b) => (
          <button
            key={b.label}
            type="button"
            disabled={busy}
            onClick={() => (b.ask ? setAsking(b) : void send(b.body, b.after))}
            className={buttonClass(b.primary ? "primary" : "secondary", "break-words")}
          >
            {b.label}
          </button>
        ))}
      </div>
      {asking?.ask && (
        <AskSheet
          id={askId}
          question={asking.ask}
          yes={asking.label}
          no={props.notNow}
          seal
          onAnswer={(yes) => {
            setAsking(null);
            if (yes) void sheetGone().then(() => send(asking.body, asking.after));
          }}
        />
      )}
      <Note note={note} />
    </div>
  );
}

/** Pick a tracked alliance, then one button: start a room with it invited, or invite it into `room`. */
export function WarRoomPick(props: {
  slug: string;
  id: string;
  room: number | null;
  choices: { unionId: number; label: string }[];
  words: { pick: string; choose: string; go: string; hint?: string };
  errors: WarRoomErrors;
}) {
  const { busy, note, send } = useWrite(props.slug, props.errors);
  const [requestId] = useState(newRequestId);
  const [target, setTarget] = useState(0);
  const go = () => {
    if (target === 0) return;
    // After an invite the alliance leaves the list, so the choice goes back to none.
    void send(
      props.room === null
        ? { action: "start", target, requestId }
        : { action: "invite", room: props.room, target },
    ).then((done) => done && setTarget(0));
  };
  return (
    <form
      data-write
      className="mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <label htmlFor={props.id} className="block text-body-sm font-semibold">
        {props.words.pick}
      </label>
      <select
        id={props.id}
        value={target}
        onChange={(e) => setTarget(Number(e.target.value))}
        aria-describedby={props.words.hint ? `${props.id}-hint` : undefined}
        className={`${FIELD} mt-1 sm:max-w-sm`}
      >
        <option value={0}>{props.words.choose}</option>
        {props.choices.map((c) => (
          <option key={c.unionId} value={c.unionId}>
            {c.label}
          </option>
        ))}
      </select>
      {props.words.hint && (
        <p id={`${props.id}-hint`} className="mt-1 text-body-sm text-ink/75">
          {props.words.hint}
        </p>
      )}
      <button
        type="submit"
        disabled={busy || target === 0}
        className={buttonClass("primary", "mt-3")}
      >
        {props.words.go}
      </button>
      <Note note={note} />
    </form>
  );
}

/** Pick one of the game's cities, by level, then one button: the viewer's alliance plans to take it (D187
 * decision 6). The game's rules are flagged on the page, never checked here. */
export function WarRoomCityPick(props: {
  slug: string;
  room: number;
  groups: { label: string; choices: { value: string; label: string }[] }[];
  words: { pick: string; choose: string; go: string };
  errors: WarRoomErrors;
}) {
  const { busy, note, send } = useWrite(props.slug, props.errors);
  const [city, setCity] = useState("");
  const id = useId();
  const go = () => {
    const [x, y] = city.split(",").map(Number);
    if (!x || !y) return;
    void send({ action: "pick", room: props.room, x, y, on: true }).then(
      (done) => done && setCity(""),
    );
  };
  return (
    <form
      data-write
      className="mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <label htmlFor={id} className="block text-body-sm font-semibold">
        {props.words.pick}
      </label>
      <select
        id={id}
        value={city}
        onChange={(e) => setCity(e.target.value)}
        className={`${FIELD} mt-1 sm:max-w-sm`}
      >
        <option value="">{props.words.choose}</option>
        {props.groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.choices.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <button
        type="submit"
        disabled={busy || city === ""}
        className={buttonClass("primary", "mt-3")}
      >
        {props.words.go}
      </button>
      <Note note={note} />
    </form>
  );
}
