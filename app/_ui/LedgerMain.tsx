// The ledger's main column down to Next update (moved out of EventView.tsx for its length, issue 1172): the
// part the KvK matchup sits beside from 1280.
import { TextLink } from "@/lib/brand/components/TextLink";
import { type Dictionary } from "@/lib/copy";
import type { getEventPage } from "@/lib/queries/event-page";
import { fill } from "@/lib/words";

import { emptyLine, type ComparisonRow } from "./event-rows";
import { type Clock } from "./format";
import { LiveSlot } from "./KeepPlace";
import { toStatRow } from "./LedgerRow";
import { sharedAllianceList } from "./public-reads";
import { Basis } from "./SoFar";
import { StatTable } from "./StatTable";
import { NextUpdate } from "./Status";
import { WindowsNote } from "./WindowsNote";

type Page = NonNullable<Awaited<ReturnType<typeof getEventPage>>["page"]>;

/** Under the ledger: the way to every alliance on the server (D133); none before the first board. */
async function AllAlliancesLink({ copy }: { copy: Dictionary }) {
  const n = (await sharedAllianceList(1)).total;
  if (n === 0) return null;
  return (
    <p className="mt-2">
      <TextLink href="/alliances" className="inline-flex min-h-11 items-center text-sm font-medium">
        {fill(copy.alliances.link, { n })}
        <span aria-hidden="true">&nbsp;→</span>
      </TextLink>
    </p>
  );
}

/** The ledger's table. */
function Ledger({
  page: { detail, names },
  rows,
  newest,
  clock,
  copy,
}: {
  page: Page;
  rows: ComparisonRow[];
  /** The newest reading while there is no End; null otherwise. */
  newest: Date | null;
  clock: Clock;
  copy: Dictionary;
}) {
  return (
    <StatTable
      leadLabel={copy.ledger.alliance}
      columns={[copy.ledger.might, copy.ledger.kills, copy.ledger.members]}
      rows={rows.map((r) => toStatRow(detail.id, r, newest, names.get(r.unionId), clock, copy))}
      empty={emptyLine(detail.manual, detail.snapshots.length, copy)}
      copy={copy}
    />
  );
}

/** The ledger's main column down to Next update, which the KvK matchup sits beside from 1280 (issue 1172): the
 * live sections on a page that opened live, what the figures are read from, the ledger and its links. */
export function LedgerMain({
  page,
  rows,
  newest,
  next,
  ended,
  basis,
}: {
  page: Page;
  rows: ComparisonRow[];
  newest: Date | null;
  /** When the numbers next change (`nextAt`). */
  next: Date | null;
  /** The End has run. */
  ended: boolean;
  basis: Parameters<typeof Basis>[0];
}) {
  const { clock, copy } = basis;
  return (
    <>
      <LiveSlot at="above" />
      <Basis {...basis} note={copy.ledger.soFarRanks} />
      <WindowsNote several={page.detail.several && ended} copy={copy} />
      <Ledger {...{ page, rows, newest, clock, copy }} />
      <AllAlliancesLink copy={copy} />
      <NextUpdate at={next} manual={page.detail.manual} clock={clock} copy={copy} />
    </>
  );
}
