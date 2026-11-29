// Member history (D60, issue 197): one collapsible card per stored roster, newest first. The head says when
// the data was read (a daily read, or an event's Start or End) and since when the card counts. Every
// card starts closed and fetches its contents when first opened (MemberHistoryBody). Below 640 px and
// above, the same card.
import { type Dictionary } from "@/lib/copy";
import type { HistoryEntry } from "@/lib/queries";
import { fill } from "@/lib/words";

import { EventLabel } from "./EventLabel";
import { joinedText, leftText, type Clock } from "./format";
import type { HistoryFilter } from "./member-history";
import { LazyCardBody } from "./MemberHistoryBody";

const MUTED = "text-ink/70";

/** `+3 joined · −2 left · 1 renamed`, the kinds with none left out; for none "No member changes." (issue
 * 473), or nothing when the card's changes are not shown. Null for the first card. */
function countsText({ counts: c, spansWindows }: HistoryEntry, copy: Dictionary) {
  if (!c) return null;
  const parts = [
    c.joined > 0 && joinedText(c.joined, copy),
    c.left > 0 && leftText(c.left, copy),
    c.renamed > 0 && fill(copy.history.renamedCount, { n: c.renamed }),
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(" · ");
  return spansWindows ? null : copy.history.noChange;
}

/** The card's summary: when the data was read (a daily read, or an event's Start or End) and since when,
 * with the ▾ that opens and closes it. The whole row is the 44 px control. */
function CardHead({ entry, clock, copy }: { entry: HistoryEntry; clock: Clock; copy: Dictionary }) {
  const h = copy.history;
  const counts = countsText(entry, copy);
  return (
    <summary className="tint-button flex min-h-11 items-center justify-between gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
      <div className="min-w-0">
        <h2 className="font-subhead text-display-sm leading-tight">
          {entry.event ? (
            <>
              <EventLabel event={entry.event} clock={clock} copy={copy} /> ·{" "}
              {entry.event.phase === "before" ? copy.status.start : copy.status.end}
            </>
          ) : (
            h.daily
          )}
        </h2>
        <p className={`text-sm ${MUTED}`}>
          {clock.at(entry.at)}
          {entry.since && <> · {fill(h.since, { time: clock.at(entry.since) })}</>}
        </p>
        {counts && <p className="text-sm">{counts}</p>}
      </div>
      <span
        aria-hidden="true"
        className="text-plum transition-transform duration-150 group-open/card:rotate-180 motion-reduce:transition-none"
      >
        ▾
      </span>
    </summary>
  );
}

/** A collapsible card (native `<details>`), closed; its contents are fetched on the first open. */
export function HistoryCardView({
  unionId,
  entry,
  filter,
  clock,
  copy,
}: {
  unionId: number;
  entry: HistoryEntry;
  filter: HistoryFilter | null;
  clock: Clock;
  copy: Dictionary;
}) {
  return (
    <li className="drawn-card mb-3">
      <details className="group/card">
        <CardHead entry={entry} clock={clock} copy={copy} />
        <LazyCardBody
          unionId={unionId}
          at={entry.at.toISOString()}
          filter={filter}
          first={entry.since === null}
          // Left out, not undefined, of the other cards: their page data does not change.
          {...(entry.spansWindows && { spansWindows: true })}
        />
      </details>
    </li>
  );
}
