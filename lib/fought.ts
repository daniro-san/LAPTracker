// Where we fought (issue 941, D174): the one rule that turns a KvK's side and server, as the owner set them on
// /admin, into words. Each caller passes its own words: the desk names a blank side ("Side not set") so
// officers can fill it in; the public pages pass null and say nothing about it (D174 amendment 2026-12-01).
// Neither ever infers a side. A defence is at home, so its server is never named.
import { fill } from "./words";

export interface FoughtWords<NotSet extends string | null = string> {
  /** `{server}`: the other server. */
  attack: string;
  defence: string;
  /** Neither set; null says nothing. */
  notSet: NotSet;
  /** A blank side with a server set. `{server}`: that server. */
  notSetOn: string;
}

/** "Attack on server 324", "Defence at home", the server alone (`notSetOn`) or `notSet`. */
export function foughtWords<NotSet extends string | null>(
  { side, server }: { side: "attack" | "defence" | null; server: number | null },
  words: FoughtWords<NotSet>,
): string | NotSet {
  if (side === "defence") return words.defence;
  if (server === null) return words.notSet;
  return fill(side === "attack" ? words.attack : words.notSetOn, { server });
}
