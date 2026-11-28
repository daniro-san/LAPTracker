// How `/kills` and `/player` (issue 922) write a name, a number, a reading and an event. Names come from the
// game and event titles from the owner: in a message they show literally, link nothing and reach no one
// (`discordCallout`); in a completion, which is plain text, hidden characters are taken out. Both are cut.
// Numbers are the pages' compact ones (D78), times the server's (ST). Pure.
import { compactLarge } from "../compact";
import { dateWords } from "../date-words";
import { cleanCallout, discordCallout } from "../post-callout";
import type { RangeRead } from "../queries";
import { isGeneratedName, serverDay } from "../schedule";
import {
  WORKSPACE_DICTIONARIES,
  type WorkspaceDictionary,
  type WorkspaceLanguage,
} from "./dictionary";
import type { LookupEvent } from "./lookup-reads";

/** The longest a name may be, before it is escaped. */
export const NAME_MAX = 40;
const TITLE_MAX = 60;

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

export const plainName = (text: string) => cut(cleanCallout(text), NAME_MAX);
/** A name or a tag in a message. */
export const safeName = (text: string) => discordCallout(plainName(text));
/** ` [OWL]`, or nothing. The brackets are escaped, so they never open a link. */
export const safeTag = (tag: string | null) => (tag ? ` \\[${safeName(tag)}\\]` : "");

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
  /** Whether these moments fall on more than one server day. */
  twoDays: (moments: readonly { at: Date }[]) => boolean;
}

export function lookupWords(language: WorkspaceLanguage, serverTz: string): LookupWords {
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
    twoDays: (moments) =>
      new Set(moments.map((m) => serverDay(m.at, { SERVER_TZ: serverTz }))).size > 1,
  };
}

/** An event's heading in a message: its label, and "so far" until its End is read. */
export const eventHeading = (w: LookupWords, e: LookupEvent, ended: boolean) =>
  `${discordCallout(w.event(e))}${ended ? "" : ` · **${w.t["lookup.soFar"]}**`}`;

/** What a person asked, as text: every part is checked again each time it is answered. */
export type LookupAsk =
  | { kind: "kills"; event: string; from: string; to: string; alliance: string }
  | { kind: "player"; name: string; event: string };

export interface LookupAnswer {
  /** The message's text, in Discord's markdown. */
  text: string;
  /** Answers with figures only: the same question with every part resolved, for "Post to channel". */
  ask: LookupAsk | null;
}

/** An answer with no figures: why there are none. */
export const noFigures = (text: string): LookupAnswer => ({ text, ask: null });
