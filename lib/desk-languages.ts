// The languages of the Officers' Desk and the members' board (D71, issue 1045): the one list every type,
// switch, setting, cookie, message, Discord post, notification, database check and test reads. English is
// the source; each other language is a full copy of the desk dictionary (lib/private/dictionary*.ts).
// It imports nothing, so lib/ai, lib/analytics and the schema read it as well as lib/private.
// Adding a language: docs/handoff/chore-1045-desk-languages.md, "How to add a desk language".
export const DESK_LANGUAGES = ["en", "pt-BR", "fr", "ru"] as const;
export type DeskLanguage = (typeof DESK_LANGUAGES)[number];

/**
 * How each language is named: `short` on the EN · PT · FR switch, `name` in itself (pickers, the theft
 * warning's tabs, the "for me" buttons), `flag` before the name in Discord, and `english`, the name a
 * model is told to write in.
 */
export const DESK_LANGUAGE_NAMES: Readonly<
  Record<DeskLanguage, { short: string; name: string; flag: string; english: string }>
> = {
  en: { short: "EN", name: "English", flag: "🇬🇧", english: "English" },
  "pt-BR": {
    short: "PT",
    name: "Português",
    flag: "🇧🇷",
    english: "Brazilian Portuguese (pt-BR)",
  },
  fr: { short: "FR", name: "Français", flag: "🇫🇷", english: "French" },
  ru: { short: "RU", name: "Русский", flag: "🇷🇺", english: "Russian" },
};

/** Whether a value (a cookie, a saved setting, a request field) is one of the desk's languages. */
export const isDeskLanguage = (value: unknown): value is DeskLanguage =>
  DESK_LANGUAGES.includes(value as DeskLanguage);

/** The value when it is a desk language, else English. */
export const deskLanguageOr = (value: unknown): DeskLanguage =>
  isDeskLanguage(value) ? value : "en";

/** A language's base tag, as browsers and the game write it: "pt-BR" → "pt". */
export const baseTag = (language: DeskLanguage): string => language.split("-")[0] ?? language;

/** One record over every desk language, each value made by `make`. */
export const perDeskLanguage = <T>(make: (language: DeskLanguage) => T): Record<DeskLanguage, T> =>
  Object.fromEntries(DESK_LANGUAGES.map((l) => [l, make(l)])) as Record<DeskLanguage, T>;

/** The list as a SQL `in (…)` body, for the schema's check constraints: `'en', 'pt-BR', 'fr'`. */
export const DESK_LANGUAGES_SQL = DESK_LANGUAGES.map((l) => `'${l}'`).join(", ");
