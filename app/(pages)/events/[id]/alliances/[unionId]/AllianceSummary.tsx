// The event alliance page's totals band (moved out of page.tsx for its length, issue 905): three figures,
// then rank, marks and Details.
import { DetailTable, figureRows, type RankPair } from "@/app/_ui/DetailLines";
import type { Clock } from "@/app/_ui/format";
import { KillsContextLines } from "@/app/_ui/KillsContext";
import { Delta, Num, Rank } from "@/app/_ui/Num";
import { SplitMark } from "@/app/_ui/SplitMark";
import { LABEL, type StatMetric } from "@/app/_ui/StatTable";
import { FreshDots, SideHead, type FreshState } from "@/app/_ui/Status";
import { WindowsNote } from "@/app/_ui/WindowsNote";
import { rankDelta } from "@/lib/compute";
import type { Dictionary } from "@/lib/copy";
import type { AllianceRow, getAllianceDetail, Ranks } from "@/lib/queries";

const fresh = (a: AllianceRow | null): FreshState | null =>
  a ? { isFresh: a.isFresh, updatedAt: a.sourceUpdatedAt, failed: a.failed } : null;

type Detail = NonNullable<Awaited<ReturnType<typeof getAllianceDetail>>>;
type Ledger = Partial<Record<"before" | "after", Ranks>> | undefined;

function rankPairs(detail: Detail, ledger: Ledger, canMove: boolean) {
  const pair = (before: number | null | undefined, after: number | null | undefined): RankPair => ({
    before: before ?? null,
    after: after ?? null,
    move: canMove ? rankDelta(before, after) : null,
  });
  return {
    might: pair(ledger?.before?.might, ledger?.after?.might),
    kills: pair(ledger?.before?.kills, ledger?.after?.kills),
    server: pair(detail.before?.serverRank, detail.after?.serverRank),
  };
}

export const severalOf = (detail: Detail) => (detail.windows ?? 1) > 1;

/** The lines under the kills gain (issue 924), across the band: a third of a phone is too narrow for them. */
function KillsLines({ metrics, copy }: { metrics: StatMetric[]; copy: Dictionary }) {
  const m = metrics.find((x) => x.context);
  if (!m?.context) return null;
  return (
    <p className="border-t border-rule px-2 py-2 sm:px-4">
      <span className={LABEL}>{m.label}</span>
      <KillsContextLines context={m.context} copy={copy} className="sm:hidden" />
      <KillsContextLines
        context={m.context}
        copy={copy}
        inline
        className="hidden sm:ml-2 sm:inline"
      />
    </p>
  );
}

/** The alliance's totals as one band (no second title): three figures, then rank, marks and Details. */
export function Summary({
  detail,
  metrics,
  ledger,
  canDelta,
  page,
  clock,
  copy,
}: {
  detail: Detail;
  metrics: StatMetric[];
  ledger: Ledger;
  canDelta: boolean;
  /** This page's path: the split's joiners and leavers open its member list. */
  page: string;
  clock: Clock;
  copy: Dictionary;
}) {
  const { before, after } = detail;
  const ranks = rankPairs(detail, ledger, canDelta);
  return (
    <section aria-label={copy.ledger.alliance} className="drawn-card">
      <dl className="grid grid-cols-3 divide-x divide-rule">
        {metrics.map((m) => (
          <div key={m.label} className="min-w-0 px-2 py-2 sm:px-4">
            <dt className={LABEL}>{m.label}</dt>
            <dd className="text-xl font-medium tabular-nums">
              <Num n={m.value} />
            </dd>
            <dd className="text-sm tabular-nums">
              <Delta
                delta={m.delta}
                base={m.base ?? null}
                stack
                memberMark={m.memberMark === true}
                mark={
                  m.split &&
                  m.delta !== null && (
                    <SplitMark total={m.delta} split={m.split} name={m.label} page={page} />
                  )
                }
              />
            </dd>
          </div>
        ))}
      </dl>
      <KillsLines metrics={metrics} copy={copy} />
      <WindowsNote
        several={severalOf(detail)}
        copy={copy}
        className="border-t border-rule px-2 py-2 sm:px-4"
      />
      <details className="group/more border-t border-rule px-2 sm:px-4">
        <summary className="details-bar flex min-h-11 items-center gap-3 text-sm [&::-webkit-details-marker]:hidden">
          <span className="inline-flex items-baseline gap-2 text-base">
            <span className={LABEL}>{copy.ledger.rank}</span>
            <Rank n={ranks.might.after ?? ranks.might.before} move={ranks.might.move} />
          </span>
          <FreshDots before={fresh(before)} after={fresh(after)} copy={copy} />
          <span className="drawn-frame-soft tint-button ml-auto inline-flex min-h-11 items-center gap-1 px-3 font-medium text-plum group-open/more:bg-plum/10">
            {copy.ledger.details}
            <span
              aria-hidden="true"
              className="transition-transform duration-150 group-open/more:rotate-180 motion-reduce:transition-none"
            >
              ▾
            </span>
          </span>
        </summary>
        <div className="border-t border-rule pb-2 pt-2 text-sm">
          <DetailTable
            corner={clock.zone}
            from={<SideHead s={fresh(before)} clock={clock} copy={copy} />}
            to={after && <SideHead s={fresh(after)} clock={clock} copy={copy} />}
            rows={figureRows(metrics, ranks, copy.ledger.ranking)}
          />
        </div>
      </details>
    </section>
  );
}
