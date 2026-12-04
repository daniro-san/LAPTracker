"use client";

// /admin's New alliances card (D130, issue 453): "Create the invite link" for a tracked alliance with no
// workspace, the links made with their state and Cancel, and the requests with Approve (the same link) and
// Decline (an optional reason). Each press sends the PIN as x-edit-pin, like the Workspaces card. A link is
// shown once, with Copy the message and Copy the link; the server keeps only its hash. After Approve the
// requester continues from their own request page, so the link waits behind "Show the link" (D185).
// A waiting request can be deleted as spam with D123's shared Delete and Undo (issue 1246).
// Approving or inviting counts as `admin_workspace_approved` (issue 486).
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { DeleteButton, UndoLine } from "@/app/(private)/_ui/DeleteRecord";
import { track } from "@/lib/analytics/events";
import { buttonClass } from "@/lib/brand/components/Button";
import { copy } from "@/lib/copy";
import { fill } from "@/lib/words";

import { ConfirmSheet } from "./ConfirmSheet";
import { utcDay } from "./dates";
import { Result } from "./outcome";
import { forgetPin, PinSheet, savedPin } from "./PinSheet";
import { Field, FIELD } from "./WorkspaceForm";

const t = copy.admin.invites;

export interface InviteRowView {
  id: number;
  alliance: string;
  line: string;
  open: boolean;
}
export interface RequestRowView {
  id: number;
  alliance: string;
  player: string;
  line: string;
  roster: string;
  /** A claimed R5 that the roster lists as R4, highlighted; null otherwise. */
  warning: string | null;
  /** "Approved 20 Nov" once answered; null while waiting. */
  decided: string | null;
}

type Answer = Record<string, unknown>;
export interface LinkView {
  head: string;
  help: string;
  url: string;
  /** A ready message for the R5 or R4, with the link and its end date. */
  message: string;
  /** Made by Approve: the requester continues on their own, so the link is folded. */
  approved: boolean;
}
type Call = { body: unknown; alliance: string; done?: (a: Answer) => void };
/** Sends one action with the PIN, asking for it first when this tab has none: its answer code, or "ok". */
type Send = (body: unknown) => Promise<string>;

const dateText = (iso: string) => utcDay(new Date(iso));

function usePinPost() {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [link, setLink] = useState<LinkView | null>(null);
  /** The open PIN sheet's answer: the PIN, or null when cancelled. */
  const [asking, setAsking] = useState<((pin: string | null) => void) | null>(null);
  const [busy, refresh] = useTransition();
  const pin = () =>
    new Promise<string | null>((resolve) => {
      const saved = savedPin();
      if (saved) resolve(saved);
      else setAsking(() => resolve);
    });
  async function post(body: unknown, pin: string) {
    const res = await fetch("/api/admin/invites", {
      method: "POST",
      headers: { "x-edit-pin": pin, "content-type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const answer = ((await res?.json().catch(() => ({}))) ?? {}) as Answer;
    if (res?.status === 401) forgetPin();
    return { ok: res?.ok === true, answer };
  }
  async function send(call: Call, pin: string) {
    const { ok, answer } = await post(call.body, pin);
    if (!ok) {
      const code = String(answer.code ?? "failed") as keyof typeof t.errors;
      return setMessage(`✗ ${t.errors[code] ?? t.errors.failed}`);
    }
    if (typeof answer.link === "string") {
      track("admin_workspace_approved");
      setLink(linkView(answer.link, dateText(String(answer.expires_at)), call.alliance, call.body));
    }
    refresh(() => router.refresh());
  }
  const run = (call: Call) => {
    setMessage(null);
    setLink(null);
    void pin().then((p) => {
      if (p) void send(call, p);
    });
  };
  const sendOnly: Send = async (body) => {
    const p = await pin();
    if (!p) return "failed";
    const { ok, answer } = await post(body, p);
    return ok ? "ok" : String(answer.code ?? "failed");
  };
  const answer = (p: string | null) => {
    asking?.(p);
    setAsking(null);
  };
  const sheet = asking && <PinSheet onCancel={() => answer(null)} onUnlocked={(p) => answer(p)} />;
  return {
    run,
    send: sendOnly,
    refresh: () => refresh(() => router.refresh()),
    message,
    link,
    sheet,
    busy,
  };
}

/** What the answer box says: an invite's link to send, or an approval's link kept as a fallback. */
export function linkView(url: string, date: string, alliance: string, body: unknown): LinkView {
  const approved = (body as { action?: unknown }).action === "approve";
  return {
    head: fill(approved ? t.link.approvedHead : t.link.head, { alliance }),
    help: fill(approved ? t.link.approvedHelp : t.link.help, { date }),
    url,
    message: fill(t.link.message, { alliance, url, date }),
    approved,
  };
}

function CopyButton(props: { text: string; label: string; primary?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={buttonClass(props.primary ? "primary" : "secondary", "font-semibold")}
      onClick={() =>
        void navigator.clipboard.writeText(props.text).then(
          () => setCopied(true),
          () => setCopied(false),
        )
      }
    >
      {copied ? t.link.copied : props.label}
    </button>
  );
}

/** The link, shown once, with Copy the message and Copy the link; folded after an approval. */
export function LinkBox({ link }: { link: LinkView }) {
  const body = (
    <>
      <p className="text-body-sm break-all" data-invite-link>
        {link.url}
      </p>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={link.message} label={t.link.copyMessage} primary />
        <CopyButton text={link.url} label={t.link.copy} />
      </div>
    </>
  );
  return (
    <div className="drawn-card mt-4 grid gap-2 px-4 py-3" role="status">
      <h4 className="font-subhead text-body-lg font-semibold">{link.head}</h4>
      <p className="text-body-sm text-ink/75">{link.help}</p>
      {link.approved ? (
        <details className="group/link grid gap-2">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-plum [&::-webkit-details-marker]:hidden">
            {t.link.show}
            <span
              aria-hidden="true"
              className="transition-transform duration-150 group-open/link:rotate-180 motion-reduce:transition-none"
            >
              ▾
            </span>
          </summary>
          <div className="grid gap-2">{body}</div>
        </details>
      ) : (
        body
      )}
    </div>
  );
}

function CreateForm(props: {
  alliances: { unionId: number; label: string }[];
  run: (c: Call) => void;
}) {
  const [unionId, setUnionId] = useState(props.alliances[0]?.unionId ?? 0);
  if (props.alliances.length === 0) return <p className="mt-2">{t.create.none}</p>;
  const label = props.alliances.find((a) => a.unionId === unionId)?.label ?? "";
  return (
    <form
      className="mt-3 grid gap-3 sm:max-w-xl"
      onSubmit={(e) => {
        e.preventDefault();
        props.run({ body: { action: "create", union_id: unionId }, alliance: label });
      }}
    >
      <Field label={t.create.alliance}>
        <select
          value={unionId}
          onChange={(e) => setUnionId(Number(e.target.value))}
          className={FIELD}
        >
          {props.alliances.map((a) => (
            <option key={a.unionId} value={a.unionId}>
              {a.label}
            </option>
          ))}
        </select>
      </Field>
      <button type="submit" className={buttonClass("primary", "font-semibold")}>
        {t.create.button}
      </button>
    </form>
  );
}

/** "Delete as spam" on a waiting request (issue 1246): D123's question, then its line with Undo. */
function SpamDelete(props: {
  r: RequestRowView;
  send: Send;
  refresh: () => void;
  onDeleted: (deleteId: string) => void;
}) {
  const { r } = props;
  const names = { player: r.player, alliance: r.alliance };
  const words = { ...t.requests.spam, ask: fill(t.requests.spam.ask, names) };
  const body = (deleteId: string) => ({ action: "delete", request_id: r.id, delete_id: deleteId });
  return (
    <DeleteButton
      id={`spam-${r.id}`}
      words={words}
      send={(deleteId) => props.send(body(deleteId))}
      // null: answered or deleted meanwhile; the page shows it as it is now.
      onDeleted={(deleteId) => (deleteId ? props.onDeleted(deleteId) : props.refresh())}
    >
      <p className="mt-2 text-body-sm">{fill(t.requests.spam.detail, names)}</p>
    </DeleteButton>
  );
}

/** The row after "Delete as spam": D123's line with Undo; an Undo that worked shows the request again. */
function DeletedRow(props: {
  r: RequestRowView;
  deleteId: string;
  send: Send;
  onUndone: () => void;
}) {
  const s = t.requests.spam;
  const undo = async () => {
    const body = {
      action: "delete",
      request_id: props.r.id,
      delete_id: props.deleteId,
      undo: true,
    };
    const ok = (await props.send(body)) === "ok";
    if (ok) props.onUndone();
    return ok;
  };
  return (
    <li className="border-t border-ink/15 pb-3">
      <UndoLine
        done={fill(s.done, { player: props.r.player })}
        undo={s.undo}
        failed={s.undoFailed}
        onUndo={undo}
      />
    </li>
  );
}

function RequestRow(props: {
  r: RequestRowView;
  run: (c: Call) => void;
  send: Send;
  refresh: () => void;
}) {
  const { r, run } = props;
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  /** The delete's request id while this row is deleted as spam; its Undo uses it. */
  const [deleted, setDeleted] = useState<string | null>(null);
  if (deleted)
    return (
      <DeletedRow r={r} deleteId={deleted} send={props.send} onUndone={() => setDeleted(null)} />
    );
  return (
    <li className="grid gap-2 border-t border-ink/15 py-3">
      <p className="break-words font-semibold">{r.line}</p>
      <p className="text-body-sm">{r.roster}</p>
      {r.warning && <p className="text-body-sm font-semibold text-plum">{r.warning}</p>}
      {r.decided ? (
        <p className="text-body-sm text-ink/75">{r.decided}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonClass("primary", "font-semibold")}
            onClick={() =>
              run({ body: { action: "approve", request_id: r.id }, alliance: r.alliance })
            }
          >
            {t.requests.approve}
          </button>
          <button
            type="button"
            className={buttonClass("secondary")}
            aria-expanded={declining}
            onClick={() => setDeclining(!declining)}
          >
            {t.requests.decline}
          </button>
          <SpamDelete r={r} send={props.send} refresh={props.refresh} onDeleted={setDeleted} />
        </div>
      )}
      {declining && !r.decided && (
        <form
          className="grid gap-2 sm:max-w-xl"
          onSubmit={(e) => {
            e.preventDefault();
            const body = { action: "decline", request_id: r.id, reason: reason.trim() || null };
            run({ body, alliance: r.alliance });
          }}
        >
          <Field label={t.requests.reason}>
            <input
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
              className={FIELD}
            />
          </Field>
          <button type="submit" className={buttonClass("secondary", "font-semibold")}>
            {t.requests.declineYes}
          </button>
        </form>
      )}
    </li>
  );
}

export function InvitesCard(props: {
  alliances: { unionId: number; label: string }[];
  invites: InviteRowView[];
  requests: RequestRowView[];
  /** "Showing the newest 50…" when there are more requests; null otherwise. */
  more: string | null;
}) {
  const call = usePinPost();
  const [cancelling, setCancelling] = useState<InviteRowView | null>(null);
  return (
    <div aria-busy={call.busy}>
      <h3 className="font-subhead text-display-sm">{t.requests.head}</h3>
      {props.requests.length === 0 ? (
        <p className="mt-1 text-ink/75">{t.requests.none}</p>
      ) : (
        <ul className="mt-1">
          {props.requests.map((r) => (
            <RequestRow key={r.id} r={r} run={call.run} send={call.send} refresh={call.refresh} />
          ))}
        </ul>
      )}
      {props.more && <p className="text-body-sm text-ink/75">{props.more}</p>}
      <h3 className="mt-6 font-subhead text-display-sm">{t.create.head}</h3>
      <CreateForm alliances={props.alliances} run={call.run} />
      {call.link && <LinkBox link={call.link} />}
      {call.message && <Result message={call.message} />}
      <h3 className="mt-6 font-subhead text-display-sm">{t.invites.head}</h3>
      {props.invites.length === 0 ? (
        <p className="mt-1 text-ink/75">{t.invites.none}</p>
      ) : (
        <ul className="mt-1">
          {props.invites.map((i) => (
            <li
              key={i.id}
              className="flex flex-wrap items-center gap-2 border-t border-ink/15 py-2"
            >
              <span className="min-w-0 flex-1 break-words">{i.line}</span>
              {i.open && (
                <button
                  type="button"
                  className={buttonClass("secondary")}
                  onClick={() => setCancelling(i)}
                >
                  {t.invites.cancel}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {cancelling && (
        <ConfirmSheet
          text={fill(t.invites.cancelAsk, { alliance: cancelling.alliance })}
          onAnswer={(yes) => {
            if (yes)
              call.run({
                body: { action: "cancel", invite_id: cancelling.id },
                alliance: cancelling.alliance,
              });
            setCancelling(null);
          }}
        />
      )}
      {call.sheet}
    </div>
  );
}
