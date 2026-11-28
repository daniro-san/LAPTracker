// The completion of `/kills` and `/player` (issue 922): at most 25 choices for the option being typed, from
// the public pages' shared reads. They are matched in memory, so what the person types is never a query or a
// cache key, and a warm key press reads nothing from the database. Another option counts only once the
// public reads have it (lib/private/lookup-options.ts), so a made-up id is no cache key either.
import { fill } from "../words";
import { findAlliance, findEvent, findRead, hasStart } from "./lookup-options";
import type { LookupEvent, LookupReads } from "./lookup-reads";
import { cut, plainName, type LookupWords } from "./lookup-words";

/** Discord's limits for a completion. */
const MAX_CHOICES = 25;
const MAX_NAME = 100;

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
    .map((c) => ({ name: cut(c.name, MAX_NAME), value: c.value }));
};

/** An exact name first, then names that start with the text, then the rest, each most recently seen first. */
async function nameChoices(source: LookupReads, typed: string): Promise<Choice[]> {
  const text = typed.toLocaleLowerCase();
  const rank = (name: string) => (name === text ? 0 : name.startsWith(text) ? 1 : 2);
  return (await source.names())
    .map((p) => ({ p, name: p.name.toLocaleLowerCase() }))
    .filter(({ p, name }) => name.includes(text) || String(p.uid) === text)
    .sort((a, b) => rank(a.name) - rank(b.name))
    .slice(0, MAX_CHOICES)
    .map(({ p }) => {
      const tag = p.tag ? ` [${plainName(p.tag)}]` : "";
      // Two players may share a name: the id tells them apart.
      return {
        name: cut(`${plainName(p.name)}${tag} · ID ${p.uid}`, MAX_NAME),
        value: String(p.uid),
      };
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
  const reads = (await source.rangeReads(event.id, alliance?.id ?? null)) ?? [];
  const withDay = w.twoDays(reads);
  const from = focused === "to" ? findRead(reads, options.from ?? "", w.serverTz) : null;
  const offered = from ? reads.filter((r) => r !== from && r.at >= from.at) : reads;
  return offered.map((r) => {
    const time = w.moment(r, withDay);
    return { name: r.usable ? time : fill(w.t["lookup.notRead"], { time }), value: r.key };
  });
}

export async function choicesFor(
  source: LookupReads,
  completion: Completion,
  w: LookupWords,
): Promise<Choice[]> {
  const { kind, options, focused } = completion;
  const typed = options[focused] ?? "";
  if (focused === "name") return nameChoices(source, typed);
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
        name: `[${plainName(a.tag)}] ${plainName(a.name)}`,
        value: String(a.id),
      })),
      typed,
    );
  }
  return choicesOf(await readChoices(source, event, completion, w), typed);
}
