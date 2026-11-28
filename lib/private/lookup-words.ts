// How `/kills` and `/player` (issue 922) write a name, a number, a reading and an event. Names come from the
// game and event titles from the owner: in a message they show literally, link nothing and reach no one
// (`discordCallout`); in a completion, which is plain text, hidden characters are taken out. Both are cut, and
// isolated, so a name in Arabic or Hebrew never moves the words and figures around it.
// Numbers are the pages' compact ones (D78), times the server's (ST). Pure.
import { compactLarge } from "../compact";
import { dateWords } from "../date-words";
import { cleanCallout, discordCallout } from "../post-callout";
import type { RangeRead } from "../queries";
import { isGeneratedName, serverDay } from "../schedule";
import { fill } from "../words";
import {
  WORKSPACE_DICTIONARIES,
  type WorkspaceDictionary,
  type WorkspaceLanguage,
} from "./dictionary";
import type { LookupEvent } from "./lookup-reads";

/** The longest a name may be, before it is escaped. */
const NAME_MAX = 30;
const TAG_MAX = 10;
const TITLE_MAX = 60;

const [FSI, PDI, LRM] = ["\u2068", "\u2069", "\u200E"];
/** A name with its own direction. `cleanCallout` has taken these marks out of the name, so it cannot end it. */
const isolate = (text: string) => `${FSI}${text}${PDI}`;
/** Each line reads left to right, whatever it starts with. */
export const leftToRight = (text: string) => text.replace(/^(?=.)/gm, LRM);

/** At most `max` UTF-16 units, "…" included, never half of an emoji. */
export function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  let out = "";
  for (const char of text) {
    if (out.length + char.length >= max) break;
    out += char;
  }
  return `${out}…`;
}

const clean = (text: string, max = NAME_MAX) => cut(cleanCallout(text), max);
/** A name as people see it, for telling whether two look the same. */
export const nameKey = (text: string) => clean(text).normalize("NFKC").toLocaleLowerCase();
/** A name in a completion. */
export const plainName = (text: string, max?: number) => isolate(clean(text, max));
/** A player's or an alliance's name in a message. */
export const safeName = (text: string) => isolate(discordCallout(clean(text)));
/** ` [OWL]` in a completion, or nothing. */
export const plainTag = (tag: string | null) => (tag ? ` [${isolate(clean(tag, TAG_MAX))}]` : "");
/** ` [OWL]` in a message, or nothing. The brackets are escaped, so they never open a link. */
export const safeTag = (tag: string | null) =>
  tag ? ` \\[${isolate(discordCallout(clean(tag, TAG_MAX)))}\\]` : "";

export interface LookupWords {
  language: WorkspaceLanguage;
  t: WorkspaceDictionary;
  serverTz: string;
  /** `1.23M`, `271`: the pages' compact number, without its sign. */
  compact: (n: number) => string;
  /** `+1.23M`, `−271`, `0`. */
  signed: (n: number) => string;
  /** "12:00 ST", with its day when `withDay`. */
  time: (at: Date, withDay: boolean) => string;
  /** "Start (10:00 ST)" or "12:00 ST". */
  moment: (r: { kind: RangeRead["kind"]; at: Date }, withDay: boolean) => string;
  /** The event's title, else "Event", with its date: plain text. */
  event: (e: Pick<LookupEvent, "name" | "manual" | "eventAtUtc">) => string;
  /** Whether these moments need their day: one is not on the day the event's heading gives. */
  withDay: (event: Pick<LookupEvent, "eventAtUtc">, moments: readonly { at: Date }[]) => boolean;
  /** When the answer is made. */
  now: Date;
}

export function lookupWords(language: WorkspaceLanguage, serverTz: string, now: Date): LookupWords {
  const t = WORKSPACE_DICTIONARIES[language];
  const dates = dateWords(language, serverTz);
  const whole = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
  const compact = (n: number) =>
    Math.abs(n) < 1000 ? whole.format(Math.abs(n)) : compactLarge(n, language);
  const time = (at: Date, withDay: boolean) => `${withDay ? dates.at(at) : dates.time(at)} ST`;
  return {
    language,
    t,
    serverTz,
    compact,
    signed: (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${compact(n)}`,
    time,
    moment: (r, withDay) => {
      if (r.kind === "sample") return time(r.at, withDay);
      return `${t[r.kind === "before" ? "lookup.start" : "lookup.end"]} (${time(r.at, withDay)})`;
    },
    event: (e) => {
      const title =
        e.manual || !isGeneratedName(e.name) ? cut(cleanCallout(e.name), TITLE_MAX) : "";
      return `${title || t["lookup.event"]} · ${dates.withYear(e.eventAtUtc)}`;
    },
    withDay: (event, moments) => {
      const day = (at: Date) => serverDay(at, { SERVER_TZ: serverTz });
      return moments.some((m) => day(m.at) !== day(event.eventAtUtc));
    },
    now,
  };
}

/** An event's heading in a message: its label, and "so far" until its End is read. */
export const eventHeading = (w: LookupWords, e: LookupEvent, ended: boolean) =>
  `${isolate(discordCallout(w.event(e)))}${ended ? "" : ` · **${w.t["lookup.soFar"]}**`}`;

/** What a person asked, as text: every part is checked again each time it is answered. */
export type LookupAsk =
  | { kind: "kills"; event: string; from: string; to: string; alliance: string }
  | { kind: "player"; name: string; event: string };

export interface LookupAnswer {
  /** The message's text, in Discord's markdown. */
  text: string;
  /** Answers with figures only: the same question with every part resolved, for "Post to channel". */
  ask: LookupAsk | null;
  /** No figures only for now: on a Post press, the private answer and its button stay. */
  later?: boolean;
}

/** An answer with no figures: why there are none. */
export const noFigures = (text: string): LookupAnswer => ({ text, ask: null });
export const endBeingReadAnswer = (w: LookupWords): LookupAnswer => ({
  text: w.t["lookup.endBeingRead"],
  ask: null,
  later: true,
});

/** Why a reading asked for could not be used. `none`: there is no reading at that moment. */
export type Unusable = "none" | "stale" | "notRead";

export const whyUnusable = (r: RangeRead, stale: readonly number[]): Unusable => {
  if (r.id === 0) return "none";
  return stale.includes(r.id) ? "stale" : "notRead";
};

/** The line for a reading that could not be used, and the one used instead; `who` is null for the server. */
export function swapLine(
  w: LookupWords,
  why: Unusable,
  who: string | null,
  times: { asked: string; used: string },
): string {
  const { t } = w;
  const line = {
    none: t["lookup.swap.none"],
    stale: t[who === null ? "lookup.swap.staleAll" : "lookup.swap.stale"],
    notRead: t[who === null ? "lookup.swap.notReadAll" : "lookup.swap.notRead"],
  }[why];
  const reason = fill(line, { who: who ?? "", time: times.asked });
  return `${reason} ${fill(t["lookup.swap.used"], { time: times.used })}`;
}
