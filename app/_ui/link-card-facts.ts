// What a public page's link preview says (issue 830, D164): the card's figures and their og:description
// text, built from the facts the page itself shows: an alliance's Might, Kills and Members with their change
// and its ledger rank, a player's Might, Kills and Level, an alliance's ranks board line, an event's top
// ledger rows. The pictures are drawn in English ("en", the copy any viewer without a choice gets), since one
// picture serves every viewer; the text follows the page's language.
import type { Dictionary } from "@/lib/copy";
import { discordCopy } from "@/lib/copy-discord";
import type { CardFigure, CardNote, CardRow, LinkCard } from "@/lib/link-card";
import type { AlliancePage } from "@/lib/queries";
import type { BoardAlliance } from "@/lib/queries/alliance-list";

import { allianceHead } from "./AllianceDossier";
import type { ComparisonRow } from "./event-rows";
import { allianceLabel, compact, signOf } from "./format";
import { playerNewest, type PlayerRead } from "./PlayerDossier";
import type { StatMetric } from "./StatTable";

export const CARD_LOCALE = "en";
/** An event card's ledger rows; its text names the first three. */
const CARD_ROWS = 5;
const TEXT_ROWS = 3;

const valueText = (n: number | null, locale: string) => (n === null ? "—" : compact(n, locale));
const rankText = (n: number | null) => (n === null ? "#—" : `#${n}`);

/** A change as the page writes it: signed, compact; null when the page shows none. */
const changeNote = (delta: number | null, locale: string): CardNote | null =>
  delta === null
    ? null
    : { text: `${signOf(delta)}${compact(delta, locale)}`, sign: Math.sign(delta) };

const figuresOf = (metrics: StatMetric[], locale: string): CardFigure[] =>
  metrics.map((m) => ({
    label: m.label,
    value: valueText(m.value, locale),
    note: changeNote(m.delta, locale),
  }));

/** With several windows (D15): a kills change has its label on the picture, and an unknown one beside a might
 * change is `—`. */
const killsFigure = (f: CardFigure): CardFigure =>
  f.note
    ? { ...f, only: discordCopy.image.knownKills }
    : { ...f, note: { text: valueText(null, CARD_LOCALE), sign: 0 } };

/** One alliance in one event: its three totals with their change, then its rank by might. `several`: the
 * event has several windows. `late`: the short late-Start line (issue 1123) under a kills change; with several
 * windows "Known kills only" already says the kills are partial, and the card has no room for both. */
export function allianceCard(
  a: { tag: string; name: string; metrics: StatMetric[]; rank: number | null },
  subtitle: string | null,
  copy: Dictionary,
  locale: string,
  several = false,
  late: string | null = null,
): LinkCard {
  const changed = several && a.metrics[0]?.delta != null;
  const kills = (f: CardFigure): CardFigure => {
    if (changed) return killsFigure(f);
    return late && !several && f.note ? { ...f, only: late } : f;
  };
  return {
    title: allianceLabel(a.tag, a.name),
    subtitle,
    figures: [
      ...figuresOf(a.metrics, locale).map((f) => (f.label === copy.ledger.kills ? kills(f) : f)),
      { label: copy.ledger.rank, value: rankText(a.rank) },
    ],
  };
}

/** An event: its ledger's first rows, each with its Might and the Might's change. */
export function eventCard(
  title: string,
  subtitle: string | null,
  rows: ComparisonRow[],
  locale: string,
): LinkCard {
  const top: CardRow[] = rows.slice(0, CARD_ROWS).map((r) => {
    const might = r.metrics[0];
    return {
      rank: rankText(r.rank),
      tag: r.tag,
      name: r.name,
      value: valueText(might?.value ?? null, locale),
      note: changeNote(might?.delta ?? null, locale),
    };
  });
  return { title, subtitle, figures: [], rows: top };
}

/** A player: the name, and the alliance, Might and Kills the page's head shows as newest (`playerNewest`), and
 * the Level. */
export function playerCard(player: PlayerRead, copy: Dictionary, locale: string): LinkCard {
  const { current } = player.history;
  const { alliance, power, kills } = playerNewest(player);
  const l = copy.ledger;
  return {
    title: current.name,
    subtitle: allianceLabel(alliance.tag, alliance.name) || null,
    figures: [
      { label: l.might, value: valueText(power, locale) },
      { label: l.kills, value: valueText(kills, locale) },
      { label: l.level, value: valueText(current.lv, locale) },
    ],
  };
}

/** An alliance's own page or its history page: its label and the figures that page's head shows, which the
 * page passes (#1010). The picture and og:description are this one card. */
const allianceHeadCard = (label: string, figures: CardFigure[]): LinkCard => ({
  title: label,
  subtitle: null,
  figures,
});

/** The alliance page (`/alliances/[unionId]`): its head's Might, Members and Server rank (`allianceHead`). */
export function alliancePageCard(
  label: string,
  page: AlliancePage | null,
  board: (BoardAlliance & { day: string }) | null,
  copy: Dictionary,
  locale: string,
): LinkCard {
  const { might, members, rank } = allianceHead(page, board);
  return allianceHeadCard(label, [
    { label: copy.ledger.might, value: valueText(might, locale) },
    { label: copy.ledger.members, value: members === null ? "—" : String(members) },
    {
      label: copy.alliancePage.serverRank,
      value: rank === null ? valueText(null, locale) : rankText(rank),
    },
  ]);
}

/** The history page (`/alliances/[unionId]/history`): its ranks board line, Might and Kills with their board
 * rank; none off the board. */
export function boardCard(
  label: string,
  board: BoardAlliance | null,
  copy: Dictionary,
  locale: string,
): LinkCard {
  const l = copy.ledger;
  const figure = (name: string, value: number | null, rank: number | null): CardFigure[] =>
    value === null || rank === null
      ? []
      : [{ label: name, value: valueText(value, locale), note: { text: rankText(rank), sign: 0 } }];
  return allianceHeadCard(
    label,
    board
      ? [
          ...figure(l.might, board.power, board.powerRank),
          ...figure(l.kills, board.kills, board.killsRank),
        ]
      : [],
  );
}

/** The card's facts as one line, for og:description: `Might 1.2B +30M · Kills 4.5M · Rank #3`, or an
 * event's `#1 OGs 1.2B +30M · #2 …`. */
export function cardText(card: LinkCard): string {
  const parts = card.rows
    ? card.rows.slice(0, TEXT_ROWS).map((r) => [r.rank, r.tag || r.name, r.value, r.note?.text])
    : card.figures.map((f) => [f.label, f.value, f.note?.text]);
  return parts.map((p) => p.filter(Boolean).join(" ")).join(" · ");
}
