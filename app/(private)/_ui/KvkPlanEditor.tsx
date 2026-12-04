"use client";

// A KvK plan's editor (issue 790, D161): each role with its name, its people as chips (× takes one out) and
// "Add people", which opens a sheet of the members the roll call asks (away members left out, D103),
// searchable by name. A note, then Save and "Make the message". Save names the version it started from (a
// 409 says another officer saved first). "Make the message" builds from the saved plan only, so it is off
// while there are unsaved changes; one request id per message (D100), so a double tap makes one notice.
// Roles are jobs, never a ranking (D75): no numbers, people in name order. Issue 831: under a role's people,
// the members who said "I'm in" from their own page, "(asked)", each with Confirm (into the role, saved at
// once) and Decline (asks first, then Undo: D123, issue 427); off while the plan has unsaved changes, so an
// answer never drops an officer's edits.
// Issue 1032: under each name in the sheet, the lines the page wrote (top squad, usual hours), in name order.
// Issue 1064: the role sheet closed counts as `ws_kvk_plan_picker_opened`, with whether anyone was added in it.
// Issue 1053: the Teams section (KvkTeams) under the roles, saved with them; Save waits while a suggested
// team is neither accepted nor cleared.
import { useRouter } from "next/navigation";
import { useState } from "react";

import { track } from "@/lib/analytics/events";
import { buttonClass } from "@/lib/brand/components/Button";
import { chip, FIELD } from "@/lib/brand/components/controls";
import type { SheetWords } from "@/lib/brand/components/Sheet";
import type { KvkPlanWords } from "@/lib/private/dictionary.kvk-plan";
import { NOTE_MAX, ROLE_MAX, ROLE_NAME_MAX } from "@/lib/private/kvk-plan-message";
import { fill } from "@/lib/words";

import { Labeled, TextInput } from "./CalendarFields";
import { PeopleSheet, type Member } from "./KvkPeopleSheet";
import { Asks, type Ask, type Decline } from "./KvkPlanAsks";
import { KvkTeams, type Team } from "./KvkTeams";
import { newRequestId } from "./request-id";
import { RefusalLine, SIGNED_OUT } from "./SignedOut";

type Role = { key: number; name: string; uids: number[] };
type State = "idle" | "saving" | "saved" | "making" | "answering";

const LINK =
  "inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4";

const byName = (members: Map<number, Member>) => (a: number, b: number) =>
  (members.get(a)?.name ?? "").localeCompare(members.get(b)?.name ?? "", "en") || a - b;

function RoleCard(props: {
  role: Role;
  members: Map<number, Member>;
  words: KvkPlanWords;
  onChange: (role: Role) => void;
  onRemove: () => void;
  onPick: () => void;
  asks: Ask[];
  dirty: boolean;
  onConfirm: ((role: string, uid: number) => void) | null;
  decline: Decline;
}) {
  const { role, words } = props;
  const id = `kvk-role-${role.key}`;
  return (
    <li className="border-t border-rule py-3">
      <Labeled id={id} label={words["kvkPlan.roleName"]}>
        <TextInput
          id={id}
          value={role.name}
          maxLength={ROLE_NAME_MAX}
          onChange={(e) => props.onChange({ ...role, name: e.target.value })}
        />
      </Labeled>
      {role.uids.length === 0 ? (
        <p className="mt-2 text-body-sm">{words["kvkPlan.nobody"]}</p>
      ) : (
        <ul className="ph-no-capture mt-2 flex flex-wrap gap-2">
          {[...role.uids].sort(byName(props.members)).map((uid) => {
            const name = props.members.get(uid)?.name ?? "";
            return (
              <li key={uid}>
                <button
                  data-write
                  type="button"
                  className={chip()}
                  aria-label={fill(words["kvkPlan.removePerson"], { name, role: role.name })}
                  onClick={() =>
                    props.onChange({ ...role, uids: role.uids.filter((u) => u !== uid) })
                  }
                >
                  <span translate="no">{name}</span>
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Asks
        role={role.name}
        roleKey={role.key}
        asks={props.asks}
        words={words}
        dirty={props.dirty}
        onConfirm={props.onConfirm}
        decline={props.decline}
      />
      <p className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
        <button
          data-write
          type="button"
          className={buttonClass("secondary")}
          onClick={props.onPick}
        >
          {words["kvkPlan.add"]}
        </button>
        <button data-write type="button" className={LINK} onClick={props.onRemove}>
          {words["kvkPlan.removeRole"]}
        </button>
      </p>
    </li>
  );
}

type Answer = { code?: string; rev?: number; id?: number } | null;

async function postPlan(slug: string, body: object): Promise<{ ok: boolean; json: Answer }> {
  const res = await fetch(`/api/w/${slug}/kvk-plan`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  return { ok: res?.ok === true, json: (await res?.json().catch(() => null)) as Answer };
}

/** Declines one ask under its question's request id, or takes it back (D123): "ok" or the code. */
const declineFor =
  (slug: string, entry: number): Decline =>
  async (role, uid, requestId, undo) => {
    const answer = { action: "answer", entry, role, uid, answer: "decline", requestId };
    const { ok, json } = await postPlan(slug, { ...answer, ...(undo && { undo }) });
    return ok ? "ok" : (json?.code ?? "failed");
  };

const SAVE_REFUSAL: Record<string, keyof KvkPlanWords> = {
  stale: "kvkPlan.stale",
  invalid: "kvkPlan.invalid",
};

/** The line under the buttons: what is happening, or why "Make the message" is off. */
function statusOf(
  words: KvkPlanWords,
  s: { unnamed: boolean; pending: boolean; state: State; dirty: boolean; saved: boolean },
): string {
  if (s.unnamed) return words["kvkPlan.nameEmpty"];
  if (s.pending) return words["kvkPlan.teams.acceptFirst"];
  if (s.state === "saving") return words["kvkPlan.saving"];
  if (s.state === "making") return words["kvkPlan.making"];
  if (s.dirty) return words["kvkPlan.makeSaveFirst"];
  if (s.state === "saved") return words["kvkPlan.saved"];
  return words[s.saved ? "kvkPlan.makeHint" : "kvkPlan.unsaved"];
}

type Props = {
  slug: string;
  entry: number;
  week: string;
  roles: { name: string; uids: number[] }[];
  /** No plan saved yet: the roles are the suggestions. */
  suggested: boolean;
  note: string;
  /** The saved teams (issue 1053). */
  teams: { lead: number; uids: number[] }[];
  /** The rally role's name in every desk language and in the officer's; whether squads are on; the KvK's hour. */
  rallyNames: string[];
  rally: string;
  squadsOn: boolean;
  time: string;
  rev: number;
  members: Member[];
  noticeId: number | null;
  /** Members' "I'm in" not answered yet (issue 831), by the role's saved name. */
  asks: Ask[];
  words: KvkPlanWords;
  sheet: SheetWords;
};

/** The plan being edited, and its two writes. */
function usePlan(props: Props) {
  const { words } = props;
  const router = useRouter();
  const [roles, setRoles] = useState<Role[]>(() => props.roles.map((r, key) => ({ key, ...r })));
  const [note, setNote] = useState(props.note);
  const [teams, setTeams] = useState<Team[]>(() =>
    props.teams.map((t) => ({ ...t, suggested: false })),
  );
  const [rev, setRev] = useState(props.rev);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(!props.suggested);
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);
  const [requestId] = useState(() => newRequestId());
  const changed = () => {
    setDirty(true);
    if (state === "saved") setState("idle");
  };
  async function save() {
    setState("saving");
    setError(null);
    const plan = roles.map((r) => ({ name: r.name.trim(), uids: r.uids }));
    const kept = teams.map((t) => ({ lead: t.lead, uids: t.uids }));
    const body = { action: "save", entry: props.entry, rev, roles: plan, note, teams: kept };
    const { ok, json } = await postPlan(props.slug, body);
    if (ok && json?.rev !== undefined) {
      setRev(json.rev);
      setDirty(false);
      setSaved(true);
      return setState("saved");
    }
    setState("idle");
    const code = json?.code ?? "failed";
    setError(code === SIGNED_OUT ? SIGNED_OUT : words[SAVE_REFUSAL[code] ?? "kvkPlan.failed"]);
  }
  async function make() {
    setState("making");
    setError(null);
    const body = { action: "message", entry: props.entry, week: props.week, requestId };
    const { ok, json } = await postPlan(props.slug, body);
    if (ok && json?.id !== undefined) return router.push(`/w/${props.slug}/notices/${json.id}`);
    setState("idle");
    setError(json?.code === SIGNED_OUT ? SIGNED_OUT : words["kvkPlan.makeFailed"]);
  }
  /** Confirm one ask; the page is read again (a Confirm's new rev remounts the editor). */
  async function confirm(role: string, uid: number) {
    setState("answering");
    setError(null);
    const body = { action: "answer", entry: props.entry, role, uid, answer: "confirm" };
    const { ok, json } = await postPlan(props.slug, body);
    setState("idle");
    if (ok) return router.refresh();
    const code = json?.code ?? "failed";
    setError(
      code === SIGNED_OUT
        ? SIGNED_OUT
        : words[code === "stale" ? "kvkPlan.stale" : "kvkPlan.answerFailed"],
    );
  }
  const editRoles = (change: Role[]) => {
    setRoles(change);
    changed();
  };
  const editNote = (value: string) => {
    setNote(value);
    changed();
  };
  const editTeams = (change: Team[]) => {
    setTeams(change);
    changed();
  };
  const pending = teams.some((t) => t.suggested);
  return {
    ...{ roles, note, teams, pending, dirty, saved, state, error },
    ...{ editRoles, editNote, editTeams, save, make, confirm },
  };
}

function PlanActions(props: {
  plan: ReturnType<typeof usePlan>;
  unnamed: boolean;
  slug: string;
  noticeId: number | null;
  words: KvkPlanWords;
}) {
  const { plan, words } = props;
  const busy = plan.state !== "idle" && plan.state !== "saved";
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-rule pt-3">
      <button
        data-write
        type="button"
        disabled={busy || props.unnamed || plan.pending || (!plan.dirty && plan.saved)}
        onClick={() => void plan.save()}
        className={buttonClass("secondary")}
      >
        {words["kvkPlan.save"]}
      </button>
      <button
        data-write
        type="button"
        disabled={busy || plan.dirty}
        onClick={() => void plan.make()}
        className={buttonClass("primary")}
      >
        {words["kvkPlan.make"]}
      </button>
      <p role="status" className="w-full text-body-sm">
        {statusOf(words, { ...plan, unnamed: props.unnamed })}
      </p>
      {plan.error && (
        <RefusalLine
          text={plan.error}
          className="w-full border-l-4 border-seal pl-3 text-body-sm"
        />
      )}
      {props.noticeId !== null && (
        <a href={`/w/${props.slug}/notices/${props.noticeId}`} className={LINK}>
          {words["kvkPlan.lastMessage"]}
        </a>
      )}
    </div>
  );
}

/** A role's "Add people"; closing it counts as `ws_kvk_plan_picker_opened` (issue 1064). */
function RoleSheet(
  props: Props & { role: Role; onAdd: (uid: number) => void; onDone: () => void },
) {
  const { role, words } = props;
  return (
    <PeopleSheet
      title={fill(words["kvkPlan.pick.title"], { role: role.name })}
      members={props.members}
      words={words}
      sheet={props.sheet}
      state={(uid) => (role.uids.includes(uid) ? "added" : "add")}
      onAdd={props.onAdd}
      onClose={(picked) => {
        track("ws_kvk_plan_picker_opened", { role_picked: picked });
        props.onDone();
      }}
    />
  );
}

export function KvkPlanEditor(props: Props) {
  const { words } = props;
  const plan = usePlan(props);
  const { roles } = plan;
  const byUid = new Map(props.members.map((m) => [m.uid, m]));
  const [next, setNext] = useState(props.roles.length);
  const [picking, setPicking] = useState<number | null>(null);
  const set = (role: Role) => plan.editRoles(roles.map((r) => (r.key === role.key ? role : r)));
  const pickRole = roles.find((r) => r.key === picking);
  const free = !plan.dirty && (plan.state === "idle" || plan.state === "saved");
  return (
    <>
      {!plan.saved && <p className="mt-4 text-body-sm">{words["kvkPlan.suggested"]}</p>}
      <ul className="mt-2">
        {roles.map((role) => (
          <RoleCard
            key={role.key}
            role={role}
            members={byUid}
            words={words}
            onChange={set}
            onRemove={() => plan.editRoles(roles.filter((r) => r.key !== role.key))}
            onPick={() => setPicking(role.key)}
            asks={props.asks.filter((a) => a.role === role.name)}
            dirty={plan.dirty}
            onConfirm={free ? (...a) => void plan.confirm(...a) : null}
            decline={declineFor(props.slug, props.entry)}
          />
        ))}
      </ul>
      {roles.length < ROLE_MAX && (
        <p className="border-t border-rule pt-3">
          <button
            data-write
            type="button"
            className={buttonClass("secondary")}
            onClick={() => {
              plan.editRoles([...roles, { key: next, name: words["kvkPlan.newRole"], uids: [] }]);
              setNext(next + 1);
            }}
          >
            {words["kvkPlan.addRole"]}
          </button>
        </p>
      )}
      <KvkTeams {...props} teams={plan.teams} onChange={plan.editTeams} roles={roles} />
      <div className="mt-4 border-t border-rule pt-3">
        <Labeled id="kvk-note" label={words["kvkPlan.note"]} hint={words["kvkPlan.noteHint"]}>
          <textarea
            id="kvk-note"
            aria-describedby="kvk-note-note"
            rows={4}
            maxLength={NOTE_MAX}
            value={plan.note}
            onChange={(e) => plan.editNote(e.target.value)}
            className={FIELD}
          />
        </Labeled>
      </div>
      <PlanActions
        plan={plan}
        unnamed={roles.some((r) => r.name.trim() === "")}
        slug={props.slug}
        noticeId={props.noticeId}
        words={words}
      />
      {pickRole && (
        <RoleSheet
          {...props}
          role={pickRole}
          onAdd={(uid) => set({ ...pickRole, uids: [...pickRole.uids, uid] })}
          onDone={() => setPicking(null)}
        />
      )}
    </>
  );
}
