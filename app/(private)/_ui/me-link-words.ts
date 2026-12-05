// The words of "This is me" (ThisIsMe.tsx's Me) and of a member's own link controls (MeLink.tsx), and no
// others (issue 953): both are client components, so their words are in the page's payload, and a member's
// own page must not carry the whole dictionary with the officers' words (Alliance settings).
import type { WorkspaceDictionary } from "@/lib/private/dictionary";

const THIS_IS_ME_KEYS = [
  "members.meta.might",
  "profile.loadFailed",
  "profile.me.ask",
  "profile.me.confirm",
  "profile.me.find",
  "profile.me.gone",
  "profile.me.linked",
  "profile.me.loading",
  "profile.me.pending",
  "profile.me.noResult",
  "profile.me.none",
  "profile.me.undo",
  "profile.me.unlink",
] as const;

export type ThisIsMeWords = Pick<WorkspaceDictionary, (typeof THIS_IS_ME_KEYS)[number]>;

const ME_LINK_KEYS = [
  ...THIS_IS_ME_KEYS,
  "me.failed",
  "me.notInAlliance",
  "me.pending.cancel",
  "me.taken",
] as const;

export type MeLinkWords = Pick<WorkspaceDictionary, (typeof ME_LINK_KEYS)[number]>;

export const meLinkWords = (t: WorkspaceDictionary) =>
  Object.fromEntries(ME_LINK_KEYS.map((k) => [k, t[k]])) as MeLinkWords;
