// Where we fought (issue 941, D174): the one rule that turns a KvK's side and server, as the owner set them on
// /admin, into words. The desk debrief and the public event pages pass their own words; neither ever infers a
// side. A defence is at home, so its server is never named.
import { fill } from "./words";

export interface FoughtWords {
  /** `{server}`: the other server. */
  attack: string;
  defence: string;
  notSet: string;
  /** A blank side with a server set. `{server}`: that server. */
  notSetOn: string;
}

/** "Attack on server 324", "Defence at home", "Side not set, server 324" or "Side not set". */
export function foughtWords(
  { side, server }: { side: "attack" | "defence" | null; server: number | null },
  words: FoughtWords,
): string {
  if (side === "defence") return words.defence;
  if (server === null) return words.notSet;
  return fill(side === "attack" ? words.attack : words.notSetOn, { server });
}
