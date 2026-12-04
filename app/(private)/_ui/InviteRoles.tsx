"use client";

// /w/invite step 4 (D130, issue 453): who gets in. The leadership roles (one or more) open the Officers' Desk,
// the member roles (optional) the members' board. Or "Create them here": two roles with no permissions,
// named with the alliance's own tag and editable, and "Give me the leadership role". Step 3's install already
// grants Manage Roles, so no second Discord page is asked for (D185). If Discord refuses, the page says why
// in plain words and the lists stay. Then "Open our Officers' Desk". A server with no roles yet (issue 1087)
// opens straight on "Create them here", under the line that says so, with the default names and "Give me
// the leadership role" already set: one Create. A server that added the bot before it asked for Manage Roles
// gets a refusal, and then step 3's own install link under it.
import { useState } from "react";

import { track } from "@/lib/analytics/events";
import { buttonClass } from "@/lib/brand/components/Button";
import { CheckField } from "@/lib/brand/components/CheckField";
import { FIELD } from "@/lib/brand/components/controls";
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import { fill } from "@/lib/words";

import { errorText, NoteLine, postInvite, Step, type Note } from "./invite-client";

export interface RoleView {
  id: string;
  name: string;
  color: number;
}

const dot = (color: number) => (color ? `#${color.toString(16).padStart(6, "0")}` : "transparent");

function RoleList(props: {
  legend: string;
  help: string;
  roles: RoleView[];
  chosen: Set<string>;
  toggle: (id: string) => void;
}) {
  return (
    <fieldset className="mt-3">
      <legend className="font-semibold">{props.legend}</legend>
      <p className="text-body-sm text-ink/75">{props.help}</p>
      <div className="mt-1 grid gap-1">
        {props.roles.map((r) => (
          <CheckField
            key={r.id}
            checked={props.chosen.has(r.id)}
            onChange={() => props.toggle(r.id)}
            label={
              <span className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="inline-block size-3 shrink-0 rounded-full border border-ink/30"
                  style={{ background: dot(r.color) }}
                />
                <bdi className="break-words">{r.name}</bdi>
              </span>
            }
          />
        ))}
      </div>
    </fieldset>
  );
}

function NameField(props: { label: string; value: string; set: (v: string) => void }) {
  return (
    <label className="mt-3 grid gap-1">
      <span className="text-body-sm font-semibold">{props.label}</span>
      <input
        value={props.value}
        maxLength={100}
        onChange={(e) => props.set(e.target.value)}
        className={FIELD}
      />
    </label>
  );
}

/** "Open our Officers' Desk": the workspace made, `ws_invite_completed`, then the Desk itself. */
function Finish(props: {
  t: WorkspaceDictionary;
  leaders: Set<string>;
  members: Set<string>;
  created: boolean;
}) {
  const { t, leaders, members } = props;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const finish = async () => {
    if (leaders.size === 0) return setNote({ ok: false, text: t["invite.finish.pick"] });
    setBusy(true);
    const answer = await postInvite({
      action: "finish",
      leader_role_ids: [...leaders],
      member_role_ids: [...members].filter((id) => !leaders.has(id)),
    });
    if (answer.code || typeof answer.body.slug !== "string") {
      setBusy(false);
      return setNote({ ok: false, text: errorText(t, answer.code ?? "failed") });
    }
    track("ws_invite_completed", { roles_created: props.created });
    window.location.assign(`/w/${answer.body.slug}`);
  };
  return (
    <div className="mt-4 border-t border-ink/15 pt-3">
      <button
        type="button"
        disabled={busy}
        onClick={() => void finish()}
        className={buttonClass("primary", "w-full font-semibold")}
      >
        {busy ? t["invite.finish.creating"] : t["invite.finish.button"]}
      </button>
      <p className="mt-2 text-body-sm text-ink/75">{t["invite.finish.note"]}</p>
      <NoteLine note={note} />
    </div>
  );
}

function CreateRoles(props: {
  t: WorkspaceDictionary;
  tag: string;
  installUrl: string | null;
  open: boolean;
  onMade: (made: RoleView[]) => void;
}) {
  const { t } = props;
  const [leader, setLeader] = useState(`[${props.tag}] Leadership`);
  const [member, setMember] = useState(`[${props.tag}] Members`);
  const [giveMe, setGiveMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [refused, setRefused] = useState(false);
  const create = async () => {
    setBusy(true);
    const body = { action: "create_roles", leader, member: member.trim() || null, give_me: giveMe };
    const answer = await postInvite(body);
    setBusy(false);
    setRefused(answer.code === "no_permission");
    if (answer.code === "no_permission")
      return setNote({ ok: false, text: t["invite.create.noPermission"] });
    if (answer.code) return setNote({ ok: false, text: errorText(t, answer.code) });
    const made = (answer.body.roles as RoleView[] | null) ?? [];
    props.onMade(made);
    const list = made.map((r) => r.name).join(", ");
    const refused = answer.body.gave === "refused" || answer.body.gave === "unreachable";
    const lines = [
      fill(t["invite.create.made"], { list }),
      answer.body.member_failed ? t["invite.create.memberFailed"] : "",
      refused ? t["invite.create.gaveRefused"] : "",
    ];
    setNote({
      ok: !answer.body.member_failed,
      text: lines.filter(Boolean).join(" "),
    });
  };
  return (
    <details open={props.open} className="mt-4 border-t border-ink/15 pt-3">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-plum">
        {t["invite.create.head"]}
      </summary>
      <p className="mt-1">{t["invite.create.lead"]}</p>
      <NameField label={t["invite.create.leader"]} value={leader} set={setLeader} />
      <NameField label={t["invite.create.member"]} value={member} set={setMember} />
      <div className="mt-2">
        <CheckField
          label={t["invite.create.giveMe"]}
          checked={giveMe}
          onChange={(e) => setGiveMe(e.target.checked)}
        />
      </div>
      <button
        type="button"
        disabled={busy || leader.trim() === ""}
        onClick={() => void create()}
        className={buttonClass("secondary", "mt-2 w-full")}
      >
        {busy ? t["invite.create.creating"] : t["invite.create.button"]}
      </button>
      <NoteLine note={note} />
      {refused && props.installUrl && (
        <a
          href={props.installUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass("secondary", "mt-2 w-full")}
        >
          {t["invite.bot.add"]}
        </a>
      )}
    </details>
  );
}

export function InviteRoles(props: {
  t: WorkspaceDictionary;
  tag: string;
  roles: RoleView[];
  setRoles: (roles: RoleView[]) => void;
  /** "Reload the roles": the read, whether it waits for Discord, and its refusal (issue 1232: the refusal used to
   * go to step 3's line, hidden once the roles are read). */
  reload: { load: () => Promise<void>; busy: boolean; note: Note };
  installUrl: string | null;
}) {
  const { t, roles } = props;
  const [leaders, setLeaders] = useState(new Set<string>());
  const [members, setMembers] = useState(new Set<string>());
  const [created, setCreated] = useState(false);
  // Read once, when the step opens: after the roles are made, the page keeps its order and the fold stays open.
  const [noneAtStart] = useState(roles.length === 0);
  const flip = (set: Set<string>, id: string) => {
    const next = new Set(set);
    if (!next.delete(id)) next.add(id);
    return next;
  };
  const onMade = (made: RoleView[]) => {
    setCreated(true);
    props.setRoles([...made, ...roles.filter((r) => !made.some((m) => m.id === r.id))]);
    if (made[0]) setLeaders(new Set([...leaders, made[0].id]));
    if (made[1]) setMembers(new Set([...members, made[1].id]));
  };
  const create = (
    <CreateRoles
      t={t}
      tag={props.tag}
      installUrl={props.installUrl}
      open={noneAtStart}
      onMade={onMade}
    />
  );
  return (
    <Step id="invite-roles" head={t["invite.roles.head"]} t={t}>
      {/* Issue 500: below 640 px, "Create the roles" comes before the two role lists. Issue 1087: with no roles
          at the start, it comes right after the line that says so, open, on every width. */}
      <div className="flex flex-col">
        {roles.length === 0 ? (
          <p className="mt-1">{t["invite.roles.none"]}</p>
        ) : (
          <div>
            <RoleList
              legend={t["invite.roles.leaders"]}
              help={t["invite.roles.leadersHelp"]}
              roles={roles}
              chosen={leaders}
              toggle={(id) => setLeaders(flip(leaders, id))}
            />
            <RoleList
              legend={t["invite.roles.members"]}
              help={t["invite.roles.membersHelp"]}
              roles={roles}
              chosen={members}
              toggle={(id) => setMembers(flip(members, id))}
            />
          </div>
        )}
        {noneAtStart && create}
        <div>
          <p className="mt-3 text-body-sm text-ink/75">{t["invite.roles.assign"]}</p>
          <button
            type="button"
            disabled={props.reload.busy}
            onClick={() => void props.reload.load()}
            className={buttonClass("secondary", "mt-2")}
          >
            {props.reload.busy ? t["invite.bot.checking"] : t["invite.roles.reload"]}
          </button>
          <NoteLine note={props.reload.note} />
        </div>
        {!noneAtStart && <div className="max-sm:order-first">{create}</div>}
      </div>
      <Finish t={t} leaders={leaders} members={members} created={created} />
    </Step>
  );
}
