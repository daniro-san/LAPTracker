// The Members page's thanks box (issues 296, 347, 404, 465), rendered on the server: top donors, then who
// helped and did quests every day this week (names only), then progress this week in name order, not a
// ranking (D109), with "Share the thanks" under it (D114). Issue 909: the whole box is one closed fold, one
// line that says how many people it thanks, so the member list is near the top on a phone; from 1024 it is
// the page's margin column (MasterDetail), under a 2 px ink rule like a margin note's head. Each list says how many people it holds, "Everyone (n)" when it
// names every member; one of more than 12 starts as a fold (#975, owner's choice A), whose summary is its
// heading, its reason and that count, so the next list and Share stay near. Every name is one tap away, the
// fold never picks some names to show, and nothing says who is missing.
import type { ReactNode } from "react";

import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import { progressText, type CardFormats } from "@/lib/private/member-card";
import type { MembersView } from "@/lib/private/members";
import { fill, plural } from "@/lib/words";

import { Fold } from "./Fold";
import type { ShareThanksProps } from "./share-thanks-data";
import { ShareThanks } from "./ShareThanks";

/** A list of more than this many people starts closed (#975). */
export const THANKS_FOLD_OVER = 12;

/** "99 people", in the officer's language; "Everyone (99)" when a list names all `total` members. */
function people(n: number, total: number, t: WorkspaceDictionary, f: CardFormats) {
  if (n === total) return fill(t["thanks.everyone"], { n: f.number(n) });
  const forms = { one: t["thanks.peopleOne"], other: t["thanks.people"] };
  return fill(plural(n, forms, f.language), { n: f.number(n) });
}

/**
 * One thanks list: its heading with its count ("Helped the alliance every day this week · 99 people") and
 * its reason, then the list; a fold whose summary says the same when it holds more than 12 people.
 */
function ThanksList(props: { title: string; why?: string; n: number; children: ReactNode }) {
  if (props.n > THANKS_FOLD_OVER)
    return (
      <Fold
        className="mt-2"
        wide
        summary={
          <>
            <span className="block">{props.title}</span>
            {props.why && (
              <span className="block text-body-sm font-normal text-ink/75">{props.why}</span>
            )}
          </>
        }
      >
        <div className="pb-2">{props.children}</div>
      </Fold>
    );
  return (
    <div className="mt-4 border-t-2 border-rule pt-2">
      <h3 className="font-semibold">{props.title}</h3>
      {props.why && <p className="text-body-sm text-ink/75">{props.why}</p>}
      {props.children}
    </div>
  );
}

/** A group of names in name order, flowing on as few lines as fit, no numbers, never who is missing (D75). */
function NameGroup(props: {
  title: string;
  why: string;
  names: string[];
  /** The roster's size, for "Everyone (n)". */
  total: number;
  t: WorkspaceDictionary;
  f: CardFormats;
}) {
  const last = props.names.length - 1;
  return (
    <ThanksList
      title={`${props.title} · ${people(props.names.length, props.total, props.t, props.f)}`}
      why={props.why}
      n={props.names.length}
    >
      {/* ph-no-capture: names grouped by their coins, quests or Alliance Duel points never reach session
          replay. */}
      <ul className="ph-no-capture break-words text-body-sm">
        {props.names.map((name, i) => (
          <li key={name} className="inline">
            <bdi translate="no" className="font-semibold">
              {name}
            </bdi>
            {i < last && ", "}
          </li>
        ))}
      </ul>
    </ThanksList>
  );
}

/** The top donors with their week's donations, as the game shows them. */
function Donors(props: { title: string; donors: MembersView["thanks"]["donors"]; f: CardFormats }) {
  return (
    <div className="mt-2 min-w-0 border-t border-rule pt-1">
      <h3 className="text-body-sm font-semibold text-ink/75">{props.title}</h3>
      {/* ph-no-capture (issue 549): each name's week of donations, in their order, never reaches session
          replay. */}
      <ol className="ph-no-capture text-body-sm">
        {props.donors.map((x) => (
          <li key={x.uid} className="flex justify-between gap-2">
            <span translate="no" className="min-w-0 truncate font-semibold">
              {x.name}
            </span>
            <span className="tabular-nums">{props.f.compact(x.value)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** D109's progress in name order, then "Share the thanks" (D114), outside the list's fold. */
function SayThanks(props: {
  view: MembersView;
  t: WorkspaceDictionary;
  f: CardFormats;
  share: ShareThanksProps;
}) {
  const { t, f } = props;
  const progress = props.view.thanks.progress;
  return (
    <>
      {progress.length > 0 && (
        <ThanksList
          title={`${t["thanks.progress"]} · ${people(progress.length, props.view.members.length, t, f)}`}
          n={progress.length}
        >
          <ul className="text-body-sm">
            {progress.map((p) => (
              <li key={p.uid}>
                <bdi translate="no" className="font-semibold">
                  {p.name}
                </bdi>{" "}
                {progressText(p, t)}
              </li>
            ))}
          </ul>
        </ThanksList>
      )}
      <div className={progress.length > 0 ? "" : "mt-4 border-t-2 border-rule pt-2"}>
        <ShareThanks {...props.share} />
      </div>
    </>
  );
}

/** Everyone the box thanks, each once: the top donors, the week's people (D114) and the most improved. By name,
 * since the most improved are names only. */
export function thanked(view: MembersView, share: ShareThanksProps): number {
  const { donors, improved } = view.thanks;
  return new Set([...donors.map((x) => x.name), ...share.people.map((p) => p.name), ...improved])
    .size;
}

export function MembersThanks(props: {
  view: MembersView;
  t: WorkspaceDictionary;
  f: CardFormats;
  share: ShareThanksProps;
}) {
  const { view, t, f } = props;
  const donors = view.thanks.donors;
  const { help, quests } = view.thanks.steady;
  const improved = view.thanks.improved;
  const sharing = props.share.people;
  const total = view.members.length;
  const n = thanked(view, props.share);
  if (n === 0) return null;
  return (
    <section
      aria-labelledby="thanks"
      className="margin-note mt-4 px-4 lg:mt-0 lg:px-0 [&>details]:border-t-0 lg:[&>details]:border-t-2 lg:[&>details]:border-ink"
    >
      <Fold
        wide
        summary={<span id="thanks">{`${t["thanks.head"]} · ${people(n, Infinity, t, f)}`}</span>}
      >
        <div className="pb-3">
          {donors.length + help.length + quests.length + improved.length > 0 && (
            <p className="text-body-sm">{t["thanks.intro"]}</p>
          )}
          {donors.length > 0 && <Donors title={t["thanks.donors"]} donors={donors} f={f} />}
          {/* Issue 465: every day with a read, in name order, not a ranking; days with no read never count. */}
          {help.length > 0 && (
            <NameGroup
              title={t["thanks.help"]}
              why={t["thanks.helpWhy"]}
              names={help.map((x) => x.name)}
              total={total}
              t={t}
              f={f}
            />
          )}
          {quests.length > 0 && (
            <NameGroup
              title={t["thanks.quests"]}
              why={t["thanks.questsWhy"]}
              names={quests.map((x) => x.name)}
              total={total}
              t={t}
              f={f}
            />
          )}
          {/* Issue 467: who improved in Alliance Duel, in name order, not a ranking; never who did not. */}
          {improved.length > 0 && (
            <NameGroup
              title={t["thanks.improved"]}
              why={t["thanks.improvedWhy"]}
              names={improved}
              total={total}
              t={t}
              f={f}
            />
          )}
          {/* D114: its own block under the top lists, with the share button, which stays outside the list folds. */}
          {sharing.length > 0 && <SayThanks view={view} t={t} f={f} share={props.share} />}
        </div>
      </Fold>
    </section>
  );
}
