"use client";

// Alliance settings → Discord → Member role (issue 868): the role the bot gives when an officer approves a
// `/join` request. "Choose a role" asks the server for the roles the bot may give (below its own highest);
// "Check and save" sends the pick, which the server checks with Discord again before saving. Remove: approved
// members get no role. Only role names and ids reach the browser, and why other roles are not offered. After
// each answer the focus goes to the next control, since the one tapped may be gone (issue 976).
import { useRouter } from "next/navigation";
import { type RefObject, useEffect, useRef, useState } from "react";

import { buttonClass } from "@/lib/brand/components/Button";
import { FIELD } from "@/lib/brand/components/controls";
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import type { HiddenRoles, Role } from "@/lib/private/discord-member-role";
import { fill } from "@/lib/words";

import { postDiscord, type Note, NoteLine } from "./discord-send";
import { MemberRoleReasons } from "./MemberRoleReasons";

const REFUSALS: Record<string, keyof WorkspaceDictionary> = {
  bot_missing: "join.role.noAccess",
  token_refused: "join.role.token",
  busy: "join.role.busy",
  unreachable: "discord.check.unreachable",
  unexpected: "join.role.unexpected",
  no_manage_roles: "join.role.noManage",
  timed_out: "join.role.timedOut",
  rate_limited: "discord.check.rateLimited",
  bot_off: "discord.check.off",
  not_below: "join.role.notBelow",
};

type Offer = { roles: Role[]; hidden: HiddenRoles };
/** The controls the focus goes to, by id. */
const PICK = "member-role";
const SAVE = "member-role-save";
const CHOOSE = "member-role-choose";
const REMOVE = "member-role-remove";

/** The roles Discord offered, with Check and save and Cancel, and why others are missing. */
function RolePicker(props: {
  picker: {
    offer: Offer;
    pick: string;
    setPick: (id: string) => void;
    busy: boolean;
    save: () => void;
    cancel: () => void;
  };
  t: WorkspaceDictionary;
}) {
  const { offer, pick, setPick, busy, save, cancel } = props.picker;
  const { t } = props;
  return (
    <div className="mt-3">
      <label htmlFor={PICK} className="font-medium">
        {t["join.role.pick"]}
      </label>
      <select
        id={PICK}
        value={pick}
        onChange={(e) => setPick(e.target.value)}
        className={`${FIELD} mt-1 block w-full text-[16px]`}
      >
        {offer.roles.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
      <MemberRoleReasons hidden={offer.hidden} empty={false} t={t} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          id={SAVE}
          disabled={busy}
          onClick={save}
          className={buttonClass("primary")}
        >
          {busy ? t["join.role.loading"] : t["join.role.save"]}
        </button>
        <button type="button" disabled={busy} onClick={cancel} className={buttonClass("secondary")}>
          {t["join.role.cancel"]}
        </button>
      </div>
    </div>
  );
}

/**
 * After an answer, moves the focus to the control `go` names and scrolls the result into view, unless the
 * officer is already using something else on the page.
 */
function useNextFocus(area: RefObject<HTMLDivElement | null>) {
  const [next, setNext] = useState<{ id: string } | null>(null);
  useEffect(() => {
    const at = document.activeElement;
    if (!next || (at && at !== document.body && !area.current?.contains(at))) return;
    document.getElementById(next.id)?.focus();
    area.current?.querySelector("[data-result]")?.scrollIntoView({ block: "nearest" });
  }, [next, area]);
  return (id: string) => setNext({ id });
}

/** The card's state: the roles offered, the pick, what is under way and the last result. */
function useMemberRole(slug: string, t: WorkspaceDictionary) {
  const router = useRouter();
  const area = useRef<HTMLDivElement>(null);
  const go = useNextFocus(area);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);

  /** `from`: the button tapped, focused again when the answer is a refusal. */
  async function send(body: object, from: string, done: (json: Record<string, unknown>) => void) {
    setBusy(true);
    setNote(null);
    const res = await postDiscord(slug, body);
    setBusy(false);
    if (!res.code) return done(res.body);
    // The role can't be given any more, so neither can the list be trusted: Choose a role reads it again.
    const stale = res.code === "not_below";
    if (stale) setOffer(null);
    setNote({ ok: false, text: res.refusal ?? t[REFUSALS[res.code] ?? "join.role.failed"] });
    go(stale ? CHOOSE : from);
  }
  const finish = (text: string) => {
    setOffer(null);
    setNote({ ok: true, text });
    go(CHOOSE);
    router.refresh();
  };

  const choose = () => {
    setOffer(null);
    return send({ action: "roles" }, CHOOSE, (json) => {
      const listed = json as Offer;
      setOffer(listed);
      setPick(listed.roles[0]?.id ?? "");
      go(listed.roles.length > 0 ? PICK : CHOOSE);
    });
  };
  const save = () =>
    send({ action: "member_role", role: pick }, SAVE, () => finish(t["join.role.saved"]));
  const remove = () =>
    send({ action: "remove_member_role" }, REMOVE, () => finish(t["join.role.removed"]));
  const cancel = () => {
    setOffer(null);
    setNote(null);
    go(CHOOSE);
  };
  return { area, offer, pick, setPick, busy, note, choose, save, remove, cancel };
}

/** The last result: what went through, a refusal, or why there is no role to give. */
function Result(props: {
  result: { busy: boolean; note: Note; offer: Offer | null };
  t: WorkspaceDictionary;
}) {
  const { busy, note, offer } = props.result;
  const { t } = props;
  const done = note?.ok ? note.text : null;
  return (
    // Scrolled clear of the bottom tabs.
    <div data-result className="scroll-mb-28">
      {/* Always on the page, so a screen reader says each change. */}
      <p role="status" className={busy ? "sr-only" : done ? "mt-2 font-semibold" : undefined}>
        {busy ? t["join.role.loading"] : done}
      </p>
      {note?.ok === false && <NoteLine note={note} />}
      {!note && offer?.roles.length === 0 && (
        <MemberRoleReasons hidden={offer.hidden} empty t={t} />
      )}
    </div>
  );
}

export function DiscordMemberRole(props: {
  slug: string;
  role: string | null;
  t: WorkspaceDictionary;
}) {
  const { slug, t } = props;
  const { area, offer, note, busy, choose, remove, ...picker } = useMemberRole(slug, t);

  return (
    <div ref={area} className="mt-6">
      <h3 id="discord-member-role" className="font-subhead text-body-lg font-semibold">
        {t["join.role.head"]}
      </h3>
      <p className="mt-1">{t["join.role.lead"]}</p>
      <p className="mt-1 text-body-sm text-ink/80">{t["join.role.reinstall"]}</p>
      <p className="mt-2 font-semibold break-words">
        {props.role === null
          ? t["join.role.unset"]
          : fill(t["join.role.set"], { name: props.role })}
      </p>
      {offer && offer.roles.length > 0 ? (
        <RolePicker picker={{ ...picker, offer, busy }} t={t} />
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            id={CHOOSE}
            disabled={busy}
            onClick={choose}
            className={buttonClass("primary")}
          >
            {busy ? t["join.role.loading"] : t["join.role.choose"]}
          </button>
          {props.role !== null && (
            <button
              type="button"
              id={REMOVE}
              disabled={busy}
              onClick={remove}
              className={buttonClass("secondary")}
            >
              {t["join.role.remove"]}
            </button>
          )}
        </div>
      )}
      <Result result={{ busy, note, offer }} t={t} />
    </div>
  );
}
