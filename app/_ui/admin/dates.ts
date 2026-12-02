// Admin dates (issue 915): the glossary's date words (lib/date-words.ts) in English (D48), "ST" after a server
// time. `stClock` is the admin pages' Clock on the server's clock ("Fri, Nov 20, 18:54 ST"); `utcDay` writes a
// UTC calendar date ("Fri, Nov 20"): an invite's last day, a deletion's day. No env read, so client cards use it.
import type { Clock } from "@/app/_ui/format";
import { copy } from "@/lib/copy";
import { dateWords } from "@/lib/date-words";
import { fill } from "@/lib/words";

const t = copy.admin.time;

export function stClock(zone: string): Clock {
  const words = dateWords("en", zone);
  const st = (text: string) => fill(t.st, { time: text });
  return {
    day: words.day,
    weekday: words.day,
    long: words.long,
    hhmm: words.time,
    time: (at) => st(words.time(at)),
    at: (at) => st(words.at(at)),
    stamp: (at) => st(words.at(at)),
    zone: t.zone,
    word: "ST",
  };
}

export const utcDay = dateWords("en", "UTC").day;
