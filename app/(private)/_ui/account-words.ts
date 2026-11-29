// The account sheet's words (AccountSheet.tsx, issue 907) and no others: the sheet is also on the members'
// board, so an officer-only word (Alliance settings) never reaches a member's page through it.
import type { WorkspaceDictionary } from "@/lib/private/dictionary";

import { SHEET_KEYS } from "./sheet-words";

const ACCOUNT_KEYS = [
  ...SHEET_KEYS,
  "account.title",
  "lang.aria",
  "profile.theme",
  "profile.theme.system",
  "profile.theme.light",
  "profile.theme.dark",
  "shell.signOut",
  "shell.signOutAsk",
  "shell.stay",
] as const;

export type AccountWords = Pick<WorkspaceDictionary, (typeof ACCOUNT_KEYS)[number]>;

export const accountWords = (t: WorkspaceDictionary) =>
  Object.fromEntries(ACCOUNT_KEYS.map((k) => [k, t[k]])) as AccountWords;
