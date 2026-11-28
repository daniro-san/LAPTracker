// The completion of `/kills` and `/player` (issue 922): at most 25 choices for the option being typed, from
// the public pages' shared reads. They are matched in memory, so what the person types is never a query or a
// cache key, and a warm key press reads nothing from the database. Another option counts only once the
// public reads have it (lib/private/lookup-options.ts), so a made-up id is no cache key either.
import { fill } from "../words";
import {
  earlierName,
  findAlliance,
  findEvent,
  findRead,
  hasStart,
  idAsked,
  readsOf,
} from "./lookup-options";
import type { LookupEvent, LookupReads } from "./lookup-reads";
import { leftToRight, plainName, plainTag, whyUnusable, type LookupWords } from "./lookup-words";

/** Discord's limit for a completion. A choice's own limit, 100 characters, is kept by its parts' lengths. */
const MAX_CHOICES = 25;

export interface Choice {
  name: string;
  value: string;
}

/** A completion: the command, its options as typed so far, and the one being typed. */
export interface Completion {
  kind: "kills" | "player";
  options: Readonly<Record<string, string>>;
  focused: string;
}

const choicesOf = (all: readonly Choice[], typed: string): Choice[] => {
  const text = typed.toLocaleLowerCase();
  return all
    .filter((c) => c.name.toLocaleLowerCase().includes(text))
    .slice(0, MAX_CHOICES)
    .map((c) => ({ name: leftToRight(c.name), value: c.value }));
};

/** An earlier name's length in a choice: with the rest, a choice stays within Discord's 100 characters. */
const WAS_MAX = 18;

/** The characters a name search needs: one letter would match most players. */
const MIN_NAME = 2;

/**
 * Players by any name they have or had, or by id: an exact name first, then names that start with the text,
 * then the rest, each most recently seen first. Under MIN_NAME characters, only a whole name or an id.
 */
async function nameChoices(source: LookupReads, typed: string, w: LookupWords): Promise<Choice[]> {
  const text = typed.toLocaleLowerCase();
  if (!text) return [];
  const short = [...text].length < MIN_NAME;
  const id = idAsked(typed) ?? Number(text);
  const rank = (name: string) => {
    const lower = name.toLocaleLowerCase();
    if (lower === text) return 0;
    if (short || !lower.includes(text)) return 3;
    return lower.startsWith(text) ? 1 : 2;
  };
  return (await source.names()).players
    .map((p) => ({ p, best: Math.min(...[p.name, ...p.earlier].map(rank)) }))
    .filter(({ p, best }) => best < 3 || p.uid === id)
    .sort((a, b) => a.best - b.best)
    .slice(0, MAX_CHOICES)
    .map(({ p, best }) => {
      const was = best < 3 ? earlierName(p, (name) => rank(name) < 3) : null;
      const before = was
        ? ` · ${fill(w.t["lookup.player.was"], { name: plainName(was, WAS_MAX) })}`
        : "";
      // Two players may share a name: the id tells them apart, and is what Discord sends back.
      const name = `${plainName(p.name)}${plainTag(p.tag)} · ID ${p.uid}${before}`;
      return { name: leftToRight(name), value: `ID ${p.uid}` };
    });
}

/** The event's readings, each marked when the alliance (or every alliance) was not read there; for "to",
 * only those after "from". */
async function readChoices(
  source: LookupReads,
  event: LookupEvent,
  { options, focused }: Completion,
  w: LookupWords,
): Promise<Choice[]> {
  const typedAlliance = options.alliance ?? "";
  const alliance = typedAlliance
    ? findAlliance(await source.alliances(event.id), typedAlliance)
    : null;
  const union = alliance?.id ?? null;
  const reads = readsOf(event, await source.rangeReads(event.id, union));
  const withDay = w.withDay(event, reads);
  const stale = reads.every((r) => r.usable) ? [] : await source.staleReadings(event.id, union);
  const from = focused === "to" ? findRead(reads, options.from ?? "", w.serverTz) : null;
  const after = from && "at" in from ? from : null;
  const offered = after ? reads.filter((r) => r !== after && r.at >= after.at) : reads;
  return offered.map((r) => {
    const time = w.moment(r, withDay);
    const why = whyUnusable(r, stale) === "stale" ? "lookup.choice.stale" : "lookup.choice.notRead";
    return { name: r.usable ? time : fill(w.t[why], { time }), value: r.key };
  });
}

export async function choicesFor(
  source: LookupReads,
  completion: Completion,
  w: LookupWords,
): Promise<Choice[]> {
  const { kind, options, focused } = completion;
  const typed = options[focused] ?? "";
  if (focused === "name") return nameChoices(source, typed, w);
  const events = await source.events();
  if (focused === "event") {
    const answered = events.filter((e) => (kind === "kills" ? hasStart(e) : e.sampled));
    return choicesOf(
      answered.map((e) => ({ name: w.event(e), value: String(e.id) })),
      typed,
    );
  }
  const event = findEvent(events, options.event ?? "");
  if (!event) return [];
  if (focused === "alliance") {
    const alliances = await source.alliances(event.id);
    return choicesOf(
      alliances.map((a) => ({
        name: `${plainTag(a.tag)} ${plainName(a.name)}`.trim(),
        value: String(a.id),
      })),
      typed,
    );
  }
  return choicesOf(await readChoices(source, event, completion, w), typed);
}
