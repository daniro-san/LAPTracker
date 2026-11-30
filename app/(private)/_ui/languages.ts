// The desk's languages as the screens show them (D71): the switch's short code and each language's name in
// itself, from the one list (lib/desk-languages.ts). One table for the EN · PT · FR switch and the notices.
import { DESK_LANGUAGE_NAMES, DESK_LANGUAGES, perDeskLanguage } from "@/lib/desk-languages";
import type { WorkspaceLanguage } from "@/lib/private/dictionary";

export const LANGUAGE_CHOICES: readonly { id: WorkspaceLanguage; short: string; name: string }[] =
  DESK_LANGUAGES.map((id) => ({
    id,
    short: DESK_LANGUAGE_NAMES[id].short,
    name: DESK_LANGUAGE_NAMES[id].name,
  }));

export const LANGUAGE_CODE = perDeskLanguage((l) => DESK_LANGUAGE_NAMES[l].short);
export const LANGUAGE_NAME = perDeskLanguage((l) => DESK_LANGUAGE_NAMES[l].name);
