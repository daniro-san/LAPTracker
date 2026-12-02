"use client";

// The week's Alliance Caravans and their picks (issue 300): one Coachman, plus a VIP or a Guardian, never
// both (owner, 2026-11-16), and up to two standby ready to step in for a seat (issue 1059). Members come
// from the alliance's newest roster, found by typing part of a name. The picker suggests members first
// (issues 354, 1059), then the members who asked for that pick (issue 1130); the full list is in name order.
// Removing a pick asks first.
import { useRouter } from "next/navigation";
import { useState } from "react";

import { buttonClass } from "@/lib/brand/components/Button";
import { isolate } from "@/lib/copy";
import type { CaravanPick } from "@/lib/private/caravan-suggest";
import { STANDBY } from "@/lib/private/caravan-suggest";
import { fill } from "@/lib/words";

import type { AgendaItem, CalendarSheetWords, CaravanPickWords, Member } from "./calendar-data";
import { refusalText, sendCalendar, type Stale } from "./calendar-send";
import { useFreshOnReturn } from "./CalendarAgenda";
import { Choice, ConflictBox } from "./CalendarFields";
import { RosterPicker } from "./RosterPicker";
import { RefusalLine } from "./SignedOut";
import { Times } from "./YourTime";

type SeatKind = "vip" | "guardian";
type Field = CaravanPick;
type Picking = { item: AgendaItem; field: Field; kind: SeatKind; slot: number };
type Note = { key: string; error?: string; stale?: Stale[]; retry?: () => void };

/** A button too small for a full one (DESIGN.md "Workspace components"): the soft drawn frame, plum. */
const SMALL_BUTTON =
  "drawn-frame-soft tint-button min-h-11 px-3 text-body-sm font-semibold text-plum disabled:opacity-50";

function SeatRow(props: {
  role: string;
  member: Member | null;
  words: CalendarSheetWords;
  busy: boolean;
  onChoose: () => void;
  onRemove: () => void;
}) {
  const { words, member } = props;
  const [asking, setAsking] = useState(false);
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1">
          <span className="block text-body-sm text-ink/75">{props.role}</span>
          {member ? (
            <bdi translate="no" className="font-semibold">
              {member.name}
            </bdi>
          ) : (
            <span className="text-ink/70">{words["calendar.pick.empty"]}</span>
          )}
        </p>
        <button
          data-write
          type="button"
          disabled={props.busy}
          onClick={props.onChoose}
          className={SMALL_BUTTON}
        >
          {words[member ? "calendar.pick.change" : "calendar.pick.choose"]}
        </button>
        {member && !asking && (
          <button
            data-write
            type="button"
            disabled={props.busy}
            onClick={() => setAsking(true)}
            className="min-h-11 px-2 text-body-sm font-semibold underline underline-offset-4"
          >
            {words["calendar.pick.remove"]}
          </button>
        )}
      </div>
      {member && asking && (
        <div
          role="group"
          aria-label={words["calendar.pick.remove"]}
          className="mt-1 flex flex-wrap items-center gap-2"
        >
          <span className="text-body-sm font-semibold">
            {fill(words["calendar.pick.removeAsk"], { name: isolate(member.name) })}
          </span>
          <button type="button" onClick={() => setAsking(false)} className={buttonClass("primary")}>
            {words["calendar.delete.keep"]}
          </button>
          <button
            data-write
            type="button"
            disabled={props.busy}
            onClick={() => {
              setAsking(false);
              props.onRemove();
            }}
            className={buttonClass("secondary")}
          >
            {words["calendar.pick.remove"]}
          </button>
        </div>
      )}
    </div>
  );
}

/** One field's save; a 409 keeps a retry with the newer version for "Use mine". */
function useSeats(slug: string, words: CalendarSheetWords) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  async function save(item: AgendaItem, field: Field, value: unknown, version?: number) {
    // True once saved; false after a refusal, so the card can show the saved value again.
    setBusy(true);
    const change = { field, value, version: version ?? item.form.versions[field] ?? 0 };
    const sent = await sendCalendar(slug, {
      action: "edit",
      entry: item.entry,
      week: item.week,
      changes: [change],
    });
    setBusy(false);
    if (sent.ok) {
      setNote(null);
      router.refresh();
      return true;
    }
    const newer = sent.conflicts[0]?.version ?? 0;
    setNote(
      sent.code === "stale"
        ? {
            key: item.key,
            stale: sent.conflicts,
            retry: () => void save(item, field, value, newer),
          }
        : { key: item.key, error: refusalText(sent.code, words) },
    );
    return false;
  }
  const keep = () => {
    setNote(null);
    router.refresh();
  };
  return { busy, note, save, keep };
}

/** A standby list as the edit sends it: uids only. */
const uidsOf = (list: readonly Member[]) => list.map((m) => ({ uid: m.uid }));

/** The caravan's standby rows (issue 1059): ready to step in for a seat, never seated. */
function StandbyRows(props: {
  item: AgendaItem;
  words: CalendarSheetWords;
  seats: ReturnType<typeof useSeats>;
  onPick: (slot: number) => void;
}) {
  const { item, words, seats } = props;
  return (
    <>
      <h3 className="mt-4 text-body-sm font-semibold">{words["calendar.role.standby"]}</h3>
      <p className="text-body-sm text-ink/75">{words["calendar.standby.hint"]}</p>
      {Array.from({ length: STANDBY }, (_, slot) => (
        <SeatRow
          key={slot}
          role={`${words["calendar.role.standby"]} ${slot + 1}`}
          member={item.standby[slot] ?? null}
          words={words}
          busy={seats.busy}
          onChoose={() => props.onPick(Math.min(slot, item.standby.length))}
          onRemove={() =>
            void seats.save(item, "standby", uidsOf(item.standby.filter((_, i) => i !== slot)))
          }
        />
      ))}
    </>
  );
}

function CaravanCard(props: {
  item: AgendaItem;
  words: CalendarSheetWords;
  seats: ReturnType<typeof useSeats>;
  onPick: (field: Field, kind: SeatKind, slot?: number) => void;
}) {
  const { item, words, seats } = props;
  // Shown at once; a seated member moves with it, and a refused move shows the saved kind again.
  const [kind, setKind] = useState<SeatKind>(item.second?.kind ?? "vip");
  const note = seats.note?.key === item.key ? seats.note : null;
  const switchTo = (k: SeatKind) => {
    setKind(k);
    const seated = item.second;
    if (seated) {
      void seats
        .save(item, "second", { kind: k, uid: seated.uid })
        .then((ok) => ok || setKind(seated.kind));
    }
  };
  return (
    <section aria-labelledby={`car-${item.key}`} className="drawn-card mt-4 px-3 py-3">
      <h2 id={`car-${item.key}`} className="font-subhead text-display-sm">
        {item.dayLabel}
      </h2>
      {item.st && item.at !== null && (
        <p className="text-body-sm">
          <Times st={item.st} at={item.at} day={item.day} words={words} />
        </p>
      )}
      <SeatRow
        role={words["calendar.role.coach"]}
        member={item.coach}
        words={words}
        busy={seats.busy}
        onChoose={() => props.onPick("coach", kind)}
        onRemove={() => void seats.save(item, "coach", null)}
      />
      <Choice
        legend={words["calendar.role.second"]}
        name={`seat-${item.key}`}
        value={kind}
        options={(["vip", "guardian"] as const).map((k) => ({
          value: k,
          label: words[`calendar.role.${k}`],
        }))}
        onChange={switchTo}
      />
      <SeatRow
        role={words[`calendar.role.${kind}`]}
        member={item.second}
        words={words}
        busy={seats.busy}
        onChoose={() => props.onPick("second", kind)}
        onRemove={() => void seats.save(item, "second", null)}
      />
      <StandbyRows
        item={item}
        words={words}
        seats={seats}
        onPick={(slot) => props.onPick("standby", kind, slot)}
      />
      {note?.error && (
        <RefusalLine text={note.error} className="mt-3 border-l-4 border-seal pl-3 text-body-sm" />
      )}
      {note?.stale && (
        <ConflictBox
          conflicts={note.stale}
          words={words}
          busy={seats.busy}
          onKeep={seats.keep}
          onMine={() => note.retry?.()}
        />
      )}
    </section>
  );
}

/** What a pick can't take: one person never holds both seats, and a standby is never seated. */
function takenFor(p: Picking, words: CalendarSheetWords): { uid: number; role: string }[] {
  const { item } = p;
  const coach = item.coach && { uid: item.coach.uid, role: words["calendar.role.coach"] };
  const second = item.second && {
    uid: item.second.uid,
    role: words[`calendar.role.${item.second.kind}`],
  };
  const standby = item.standby
    .filter((_, i) => i !== p.slot)
    .map((m) => ({ uid: m.uid, role: words["calendar.role.standby"] }));
  const all = { coach: [second], second: [coach], standby: [coach, second, ...standby] }[p.field];
  return all.filter((x) => x !== null);
}

/** The value a pick of `m` saves. */
function pickValue(p: Picking, m: Member): unknown {
  if (p.field === "coach") return { uid: m.uid };
  if (p.field === "second") return { kind: p.kind, uid: m.uid };
  const next = [...p.item.standby];
  next[p.slot] = m;
  return uidsOf(next);
}

export function CaravanBoard(props: {
  items: AgendaItem[];
  roster: Member[];
  /** Per caravan week (`entry:week`), each pick's suggested members with their reasons, and who asked. */
  suggested: Record<string, CaravanPickWords>;
  words: CalendarSheetWords;
  slug: string;
}) {
  const { items, words } = props;
  useFreshOnReturn();
  const seats = useSeats(props.slug, words);
  const [picking, setPicking] = useState<Picking | null>(null);
  if (items.length === 0) {
    return <p className="drawn-card mt-4 px-4 py-5">{words["calendar.caravans.none"]}</p>;
  }
  const role = (k: SeatKind) => words[`calendar.role.${k}`];
  return (
    <>
      <p className="mt-3 text-body-sm">{words["calendar.roles.rule"]}</p>
      {items.map((item) => (
        <CaravanCard
          key={`${item.key}:${item.second?.kind ?? ""}`}
          item={item}
          words={words}
          seats={seats}
          onPick={(field, kind, slot = 0) => setPicking({ item, field, kind, slot })}
        />
      ))}
      {picking && (
        <RosterPicker
          role={
            picking.field === "second"
              ? role(picking.kind)
              : words[`calendar.role.${picking.field}`]
          }
          roster={props.roster}
          suggested={props.suggested[picking.item.key]?.[picking.field] ?? []}
          asked={props.suggested[picking.item.key]?.asked[picking.field] ?? []}
          askedHead={
            words[
              picking.field === "standby" ? "calendar.suggest.askedAny" : "calendar.suggest.asked"
            ]
          }
          how={
            words[
              picking.field === "standby" ? "calendar.suggest.how.standby" : "calendar.suggest.how"
            ]
          }
          taken={takenFor(picking, words)}
          words={words}
          onPick={(m) => {
            setPicking(null);
            void seats.save(picking.item, picking.field, pickValue(picking, m));
          }}
          onClose={() => setPicking(null)}
        />
      )}
    </>
  );
}
