// What /admin's KvK opponent card says about the saved tags (issue 991, D152): saved tags are what the Start
// reads, so the form says what is saved apart from what is only ticked or typed, and the card says what the
// Start did or will do with them. Pure. English only (D48).
import { copy } from "@/lib/copy";
import { fill } from "@/lib/words";

const t = copy.admin.kvk;

/** The form's tags beside what is saved: nothing saved, saved as shown, or changed and not yet saved. */
export type DraftState = "none" | "saved" | "unsaved";

const sameSet = (a: readonly string[], b: readonly string[]) =>
  new Set(a).size === new Set(b).size && a.every((x) => b.includes(x));

export function draftState(
  saved: { server: number | null; tags: readonly string[] },
  draft: { server: string; tags: readonly string[] },
): DraftState {
  const same =
    draft.server.trim() === String(saved.server ?? "") && sameSet(draft.tags, saved.tags);
  if (!same) return "unsaved";
  return saved.tags.length === 0 ? "none" : "saved";
}

export interface ReadsNote {
  tone: "ok" | "info" | "fail";
  text: string;
}

/**
 * What the Start does or did with the saved tags, for a KvK with an opponent server; null with no server.
 * `startAt` is the Start's time, `startText` the same in server time. No saved tags and no reading: a warning
 * before the Start, and after it the plain fact that the opponent wasn't read.
 */
export function readsNote(a: {
  server: number | null;
  tags: readonly string[];
  /**
   * The stored Start readings (`phase: "before"`), with their error when there is one. Only the tags still
   * saved count: tags can change after the Start.
   */
  starts: readonly { tag: string; error: string | null }[];
  readsExist: boolean;
  startAt: Date;
  startText: string;
  now: Date;
}): ReadsNote | null {
  if (a.server === null) return null;
  const started = a.now >= a.startAt;
  const n = a.tags.length.toLocaleString("en");
  if (a.tags.length === 0 && !a.readsExist)
    return {
      tone: "fail",
      text: started ? t.note.noneAfter : fill(t.note.noneBefore, { time: a.startText }),
    };
  if (!started && !a.readsExist)
    return {
      tone: "info",
      text: fill(t.note.savedBefore, {
        n: `${n} ${a.tags.length === 1 ? "tag" : "tags"}`,
        time: a.startText,
      }),
    };
  const read = a.starts.filter((r) => r.error === null && a.tags.includes(r.tag)).length;
  const count = `${n} ${a.tags.length === 1 ? "tag" : "tags"}`;
  return read > 0
    ? { tone: "ok", text: fill(t.note.readSome, { n: count, read: read.toLocaleString("en") }) }
    : { tone: "fail", text: fill(t.note.readNone, { n: count }) };
}
