// Alliance settings' "On this page" index (issue 585, F28): one row per card the page shows, in page order,
// each with its state in words. A row needs a look (yarn) only when something stops working: a key the
// tracker refuses, out of quota or to enter again; a webhook to paste again; the Raid Shield summary switched
// on with no channel to post to; a deletion asked. No key is a choice (D134), so it is no alarm (D75).
// Issue 1233: the cards a new alliance sets up first are numbered, in the order of START_HERE.
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import type { WebhookState } from "@/lib/private/discord-webhooks";
import type { KeyState } from "@/lib/private/tracker-key";
import { fill } from "@/lib/words";

export interface IndexRow {
  /** The card's heading id, the row's `#` target. */
  id: string;
  label: string;
  state: string | null;
  attention: boolean;
}

export interface SettingsIndexInput {
  key: KeyState;
  /** Features the alliance may switch, and how many are on; null when the owner allows none. */
  features: { on: number; allowed: number } | null;
  /** The Raid Shield check's card, shown while the check is on. */
  shield: { discord: boolean; channel: "ok" | "reenter" | "none" } | null;
  /** The Notifications card: the site has push keys. */
  push: boolean;
  discord: { channels: WebhookState[]; botOff: boolean };
  /** "Alliance link" (D177), shown while the members' board is on: whether a link works now. */
  link: { on: boolean } | null;
  /** "Posts" (D159), shown while the owner allows any catalog post: how many are on. */
  posts: { on: number; n: number } | null;
  /** "Your line on our posts" (D156), shown while `post_callouts` is on: how many posts have a line. */
  callouts: { set: number; n: number } | null;
  /** "Glossary" (#832), shown while a translating feature is on: how many words. */
  glossary: number | null;
  /** "Branding" (issue 462), always shown: the tab title as it is now. */
  branding: string;
  /** "Who can open the desk" (D181), always shown: how many people. */
  access: number;
  /** `download`: the data card is shown (D126); `deletionDate`: a deletion is asked, its date. */
  data: { download: boolean; deletionDate: string | null };
}

/** "Who can open the desk" (D181): the one row a read-only seat's index shows too. */
const accessRow = (n: number, t: WorkspaceDictionary): IndexRow => ({
  id: "desk-access",
  label: t["access.head"],
  state: fill(t["settings.state.access"], { n }),
  attention: false,
});

/** The cards a new alliance sets up first, in this order (issue 1233); the rest work as they are. */
const START_HERE = ["tracker-key", "features", "discord"];

/** "1. Tracker key": the start cards the page shows, numbered in START_HERE's order. */
function numbered(rows: IndexRow[]): IndexRow[] {
  const shown = START_HERE.filter((id) => rows.some((r) => r.id === id));
  return rows.map((r) => {
    const n = shown.indexOf(r.id);
    return n < 0 ? r : { ...r, label: `${n + 1}. ${r.label}` };
  });
}

const KEY_TROUBLE: ReadonlySet<KeyState> = new Set(["invalid", "out_of_quota", "reenter"]);

/** The cards for the alliance's own words: its line on our posts (D156) and its glossary (#832). */
function ownWordsRows(input: SettingsIndexInput, t: WorkspaceDictionary): IndexRow[] {
  const rows: IndexRow[] = [];
  if (input.callouts)
    rows.push({
      id: "callouts",
      label: t["callouts.head"],
      state: fill(t["settings.state.callouts"], input.callouts),
      attention: false,
    });
  if (input.glossary !== null)
    rows.push({
      id: "glossary",
      label: t["glossary.head"],
      state: fill(t["settings.state.glossary"], { n: input.glossary }),
      attention: false,
    });
  return rows;
}

/** Discord's row, then the alliance link's while the board is on (D177): the link is for members without it. */
function discordRows(input: SettingsIndexInput, t: WorkspaceDictionary): IndexRow[] {
  const rows: IndexRow[] = [];
  const { channels, botOff } = input.discord;
  const set = channels.filter((c) => c === "set").length;
  const count = fill(t["settings.state.channels"], { set, n: channels.length });
  rows.push({
    id: "discord",
    label: t["discord.head"],
    state: botOff ? `${count} · ${t["settings.state.botOff"]}` : count,
    attention: channels.includes("reenter"),
  });
  if (input.link)
    rows.push({
      id: "alliance-link",
      label: t["alink.head"],
      state: t[input.link.on ? "alink.on" : "alink.off"],
      attention: false,
    });
  return rows;
}

export function settingsIndex(input: SettingsIndexInput, t: WorkspaceDictionary): IndexRow[] {
  const rows: IndexRow[] = [
    {
      id: "tracker-key",
      label: t["key.head"],
      state: t[`settings.state.key.${input.key}`],
      attention: KEY_TROUBLE.has(input.key),
    },
  ];
  if (input.features)
    rows.push({
      id: "features",
      label: t["switches.head"],
      state: fill(t["settings.state.features"], input.features),
      attention: false,
    });
  if (input.shield)
    rows.push({
      id: "raid-prep",
      label: t["prep.settings.head"],
      state: t[input.shield.discord ? "settings.state.shieldOn" : "settings.state.shieldOff"],
      attention: input.shield.discord && input.shield.channel !== "ok",
    });
  if (input.push) rows.push({ id: "push", label: t["push.head"], state: null, attention: false });
  rows.push(...discordRows(input, t));
  if (input.posts)
    rows.push({
      id: "posts",
      label: t["posts.head"],
      state: fill(t["settings.state.posts"], input.posts),
      attention: false,
    });
  rows.push(...ownWordsRows(input, t), {
    id: "branding",
    label: t["branding.head"],
    state: input.branding,
    attention: false,
  });
  rows.push(accessRow(input.access, t));
  const deletion = input.data.deletionDate;
  rows.push({
    id: input.data.download ? "workspace-data" : "workspace-delete-head",
    label: t[input.data.download ? "data.head" : "delete.head"],
    state: deletion ? fill(t["settings.state.deletion"], { date: deletion }) : null,
    attention: deletion !== null,
  });
  return numbered(rows);
}
