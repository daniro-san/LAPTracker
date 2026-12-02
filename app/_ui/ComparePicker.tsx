// The compare page's two events (D57): a plain GET form, so it works without JavaScript and the URL is
// the link to share. Each option reads like the header selector's list: the title with its date, or the
// date while a scheduled event keeps its generated name (D49). ⇄ swaps A and B; the alliance or the
// player (issue 199) stays.
import Link from "next/link";

import { buttonClass } from "@/lib/brand/components/Button";
import type { Dictionary } from "@/lib/copy";
import { type AllianceComparison, comparable, type EventSummary } from "@/lib/queries";

import { eventTitle, unnamedEvent, type LabeledEvent } from "./EventLabel";
import type { Clock } from "./format";
import { InPlaceLink, QueryForm, SubmitDot } from "./InPlace";
import { LABEL } from "./StatTable";

export const COMPARE_PATH = "/events/compare";

/** `/events/compare?a=1&b=2[&alliance=3][&player=4]`. */
export function compareHref(
  a: number | null,
  b: number | null,
  unionId?: number | null,
  uid?: number | null,
) {
  const q = new URLSearchParams();
  if (a !== null) q.set("a", String(a));
  if (b !== null) q.set("b", String(b));
  if (unionId) q.set("alliance", String(unionId));
  if (uid) q.set("player", String(uid));
  return `${COMPARE_PATH}?${q}`;
}

type Choice = LabeledEvent & { id: number };

function EventSelect({
  name,
  letter,
  label,
  value,
  choices,
  clock,
  copy,
  className = "",
}: {
  name: string;
  letter: string;
  label: string;
  value: number | null;
  choices: Choice[];
  clock: Clock;
  copy: Dictionary;
  className?: string;
}) {
  return (
    <label className={`min-w-0 ${className}`}>
      <span className={`${LABEL} block`} aria-hidden="true">
        {letter}
      </span>
      <span className="sr-only">{label}</span>
      <select
        name={name}
        defaultValue={value ?? undefined}
        className="drawn-field min-h-11 w-full min-w-0 px-3 text-base"
      >
        {choices.map((e) => {
          const title = eventTitle(e);
          return (
            <option key={e.id} value={e.id}>
              {title
                ? `${title} · ${clock.day(e.eventAtUtc)}`
                : unnamedEvent(e.eventAtUtc, clock, copy)}
            </option>
          );
        })}
      </select>
    </label>
  );
}

export function ComparePicker({
  choices,
  a,
  b,
  unionId,
  uid,
  clock,
  copy,
}: {
  choices: Choice[];
  a: number | null;
  b: number | null;
  unionId: number | null;
  uid: number | null;
  clock: Clock;
  copy: Dictionary;
}) {
  const c = copy.compare;
  return (
    <QueryForm
      action={COMPARE_PATH}
      values={{ a: String(a ?? ""), b: String(b ?? "") }}
      className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto]"
    >
      <EventSelect
        name="a"
        letter="A"
        label={c.first}
        value={a}
        choices={choices}
        clock={clock}
        copy={copy}
      />
      <InPlaceLink
        href={compareHref(b, a, unionId, uid)}
        label={c.swap}
        className="tint-button inline-flex min-h-11 min-w-11 items-center justify-center font-medium text-plum"
      >
        <span aria-hidden="true">⇄</span>
      </InPlaceLink>
      {/* Below 640 px B sits under A, each select as wide as the page allows, so an event's title reads
          (issue 473); ⇄ stays beside A. */}
      <EventSelect
        name="b"
        letter="B"
        label={c.second}
        value={b}
        choices={choices}
        clock={clock}
        copy={copy}
        className="col-start-1 sm:col-start-3"
      />
      {unionId !== null && <input type="hidden" name="alliance" value={unionId} />}
      {uid !== null && <input type="hidden" name="player" value={uid} />}
      <button type="submit" className={buttonClass("primary", "col-span-full sm:col-span-1")}>
        {c.action}
        <SubmitDot />
      </button>
    </QueryForm>
  );
}

/** The event page's "⇄ Compare" (D57): this event as B, the one before as A; only with two events to pick. */
export function CompareLink({
  events,
  eventId,
  copy,
}: {
  events: Pick<EventSummary, "snapshots">[];
  eventId: number;
  copy: Dictionary;
}) {
  if (events.filter(comparable).length < 2) return null;
  return <ActionLink href={compareHref(null, eventId)} icon="⇄" label={copy.compare.action} />;
}

/** The player page's "⇄ Compare" (issue 199): the player's two newest events; only when there are two. */
export function PlayerCompareLink({
  eventIds,
  uid,
  copy,
}: {
  /** The events the player was seen in, oldest first. */
  eventIds: number[];
  uid: number;
  copy: Dictionary;
}) {
  const [a, b] = eventIds.slice(-2);
  if (a === undefined || b === undefined) return null;
  return <ActionLink href={compareHref(a, b, null, uid)} icon="⇄" label={copy.compare.action} />;
}

/**
 * The compare page's "← Back to the ledger": back to the page the comparison was opened from. The player
 * page; else the alliance's page in event B (A when B has no row for it); else event B; home without one.
 */
export function StopCompareLink({
  a,
  b,
  alliance,
  uid,
  copy,
}: {
  a: number | null;
  b: number | null;
  alliance: Pick<AllianceComparison, "unionId" | "b"> | undefined;
  uid: number | null;
  copy: Dictionary;
}) {
  const event = alliance && !alliance.b ? a : b;
  const href =
    uid !== null
      ? `/players/${uid}`
      : event === null
        ? "/"
        : alliance
          ? `/events/${event}/alliances/${alliance.unionId}`
          : `/events/${event}`;
  return <ActionLink href={href} icon="←" label={copy.compare.stop} />;
}

/** The title row's link to the server balance page (D85). */
export function BalanceLink({ copy }: { copy: Dictionary }) {
  return <ActionLink href="/alliances/balance" icon="%" label={copy.balance.title} />;
}

function ActionLink({ href, icon, label }: { href: string; icon: string; label: string }) {
  return (
    <Link
      href={href}
      className="drawn-frame-soft tint-button inline-flex min-h-11 items-center gap-1.5 px-3 text-sm font-medium text-plum"
    >
      <span aria-hidden="true">{icon}</span>
      {label}
    </Link>
  );
}
