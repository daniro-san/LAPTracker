"use client";

// A member history card's contents (D60): the copy button, then who joined, who left (and where they are
// now), who changed name, and whose kills or might changed. A card fetches them the first time it is
// opened (LazyCardBody), so the page carries only the cards' heads.
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { type Dictionary } from "@/lib/copy";
import type { HistoryCardBody } from "@/lib/queries";
import { fill } from "@/lib/words";

import { CopyRoster } from "./CopyRoster";
import { useCopy } from "./LocaleProvider";
import { parts, rosterTsv, type HistoryFilter } from "./member-history";
import { Delta, Num } from "./Num";
import { LABEL } from "./StatTable";
import { WindowsNote } from "./WindowsNote";

const MUTED = "text-ink/70";
const PLAYER = "text-link inline-flex min-h-11 min-w-0 max-w-full items-center font-medium";
/** Name, Kills, Might: the same tracks in the header and every row, so the columns line up. */
const CHANGE_COLS =
  "grid grid-cols-[minmax(0,1fr)_5rem_6rem] gap-x-2 sm:grid-cols-[minmax(0,1fr)_8rem_8rem]";
/** Members whose figures changed, shown before "Show all". */
const FIRST_CHANGES = 10;

/** `stretch`: the link covers its row (a `relative` row, issue 905). */
const player = (m: { uid: number; name: string }, stretch = false) => (
  <Link href={`/players/${m.uid}`} className={`${PLAYER} ${stretch ? "text-link-stretch" : ""}`}>
    <bdi className="min-w-0 name-fit">{m.name}</bdi>
  </Link>
);

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-t border-rule px-3 py-2">
      <h3 className={LABEL}>{label}</h3>
      <ul className="flex flex-wrap gap-x-4">{children}</ul>
    </div>
  );
}

/** A figure with its change under it; the percent is against the value before (value − change). */
function Figure({ value, change }: { value: number | null; change: number | null }) {
  return (
    <span className="text-right">
      <span className="block">
        <Num n={value} />
      </span>
      <span className="block text-xs">
        <Delta
          delta={change}
          base={value === null || change === null ? null : value - change}
          stack
        />
      </span>
    </span>
  );
}

function Changes({ body, copy }: { body: HistoryCardBody; copy: Dictionary }) {
  const row = (m: HistoryCardBody["changed"][number]) => (
    <li key={m.uid} className={`relative ${CHANGE_COLS} items-center text-sm tabular-nums`}>
      {player(m, true)}
      <Figure value={m.kills} change={m.killsChange} />
      <Figure value={m.power} change={m.powerChange} />
    </li>
  );
  const [first, rest] = [body.changed.slice(0, FIRST_CHANGES), body.changed.slice(FIRST_CHANGES)];
  return (
    <div className="border-t border-rule px-3 py-2">
      <p className={`${CHANGE_COLS} ${LABEL}`}>
        <span>{copy.ledger.member}</span>
        <span className="text-right">{copy.ledger.kills}</span>
        <span className="text-right">{copy.ledger.might}</span>
      </p>
      <ul>{first.map(row)}</ul>
      {rest.length > 0 && (
        <details>
          <summary className="text-button inline-flex min-h-11 items-center text-sm font-medium text-plum">
            {fill(copy.members.showAll, { n: body.changed.length })}
          </summary>
          <ul>{rest.map(row)}</ul>
        </details>
      )}
    </div>
  );
}

/** Left: `− Name · now in [TAG]`. */
function LeftGroup({ body, copy }: { body: HistoryCardBody; copy: Dictionary }) {
  return (
    <Group label={copy.members.left}>
      {body.left.map((m) => (
        <li key={m.uid} className="inline-flex items-center gap-1">
          <span aria-hidden="true" className="text-seal">
            −
          </span>
          {player(m)}
          {m.nowIn && (
            <span className={`text-sm ${MUTED}`}>
              · {fill(copy.history.nowIn, { tag: `[${m.nowIn.tag ?? m.nowIn.unionId}]` })}
            </span>
          )}
        </li>
      ))}
    </Group>
  );
}

/** `first`: the alliance's first stored roster, which has nothing to compare with. `spansWindows`: the page
 * says that the card's changes are not shown, so any in `loaded` are left out: an older build's response can
 * still be in the CDN's cache. `loaded` can say so alone, when a roster stored after the page was made changed
 * what the card is compared with. */
export function CardBody({
  body: loaded,
  filter,
  first,
  spansWindows = false,
}: {
  body: HistoryCardBody;
  filter: HistoryFilter | null;
  first: boolean;
  spansWindows?: boolean;
}) {
  const copy = useCopy();
  const h = copy.history;
  const hidden = spansWindows || loaded.spansWindows === true;
  const body = hidden ? { ...loaded, changed: [] } : loaded;
  const show = parts(body, filter);
  const changes = body.joined.length + body.left.length + body.renamed.length + body.changed.length;
  const note = first ? h.first : changes === 0 && !hidden ? h.noChange : null;
  return (
    <>
      <div className="flex justify-end border-t border-rule px-3 py-2">
        <CopyRoster text={rosterTsv(body.roster, copy)} />
      </div>
      {note && <p className={`border-t border-rule px-3 py-2 text-sm ${MUTED}`}>{note}</p>}
      <WindowsNote several={hidden} copy={copy} className="border-t border-rule px-3 py-2" />
      {show.joined && (
        <Group label={copy.members.joined}>
          {body.joined.map((m) => (
            <li key={m.uid}>
              <span aria-hidden="true" className="text-yarn">
                +{" "}
              </span>
              {player(m)}
            </li>
          ))}
        </Group>
      )}
      {show.left && <LeftGroup body={body} copy={copy} />}
      {show.renamed && (
        <Group label={h.renamed}>
          {body.renamed.map((r) => (
            <li key={r.uid} className="inline-flex items-center gap-1">
              <span className={MUTED}>{r.from}</span>
              <span aria-hidden="true">→</span>
              {player({ uid: r.uid, name: r.to })}
            </li>
          ))}
        </Group>
      )}
      {show.changed && <Changes body={body} copy={copy} />}
    </>
  );
}

type Load = { kind: "waiting" } | { kind: "loaded"; body: HistoryCardBody } | { kind: "failed" };

/** A closed card's contents: fetched once, the first time its `<details>` opens; "Try again" on failure. */
export function LazyCardBody({
  unionId,
  at,
  filter,
  first,
  spansWindows = false,
}: {
  unionId: number;
  /** The card's roster time, as an ISO string. */
  at: string;
  filter: HistoryFilter | null;
  first: boolean;
  spansWindows?: boolean;
}) {
  const copy = useCopy();
  const ref = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ kind: "waiting" });
  // The first time the card's <details> opens.
  useEffect(() => {
    const details = ref.current?.closest("details");
    if (!details) return;
    const onToggle = () => {
      if (details.open) setOpened(true);
    };
    onToggle();
    details.addEventListener("toggle", onToggle);
    return () => details.removeEventListener("toggle", onToggle);
  }, []);
  useEffect(() => {
    if (!opened) return;
    let live = true;
    fetch(`/api/alliances/${unionId}/history?at=${encodeURIComponent(at)}`)
      .then((r) => (r.ok ? (r.json() as Promise<HistoryCardBody>) : Promise.reject(new Error())))
      .then(
        (body) => live && setLoad({ kind: "loaded", body }),
        () => live && setLoad({ kind: "failed" }),
      );
    return () => {
      live = false;
    };
  }, [opened, attempt, unionId, at]);
  return (
    <div ref={ref} aria-busy={load.kind === "waiting"}>
      {load.kind === "loaded" && (
        <CardBody body={load.body} filter={filter} first={first} spansWindows={spansWindows} />
      )}
      {load.kind === "waiting" && (
        <p className={`border-t border-rule px-3 py-2 text-sm ${MUTED}`} aria-hidden="true">
          …
        </p>
      )}
      {load.kind === "failed" && (
        <div className="border-t border-rule px-3 py-2">
          <button
            type="button"
            onClick={() => {
              setLoad({ kind: "waiting" });
              setAttempt((n) => n + 1);
            }}
            className="drawn-frame-soft tint-button inline-flex min-h-11 items-center px-3 text-sm font-medium text-plum"
          >
            {copy.errors.server.retry}
          </button>
        </div>
      )}
    </div>
  );
}
