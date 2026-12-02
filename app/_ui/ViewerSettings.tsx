"use client";

// The header's settings menu (DESIGN.md `viewer-settings`, D38, D48): a gear whose panel holds the theme
// and, on public pages, the language, the times (server time or the viewer's own zone) and the date
// order (a native select like the language, each option its own sample). Each choice is a one-year cookie, like `theme`; the language, times and dates ones re-render the
// page on the server (router.refresh()), where requestCopy and requestClock read them. The panel is drawn
// only once it is opened, so the browser-only values in it (its zone, the cookies, the root's lang) are
// never server-rendered and cannot mismatch.
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Gear } from "@/lib/brand/components/Gear";
import { RadioField } from "@/lib/brand/components/RadioField";
import { Moon, setTheme, Sun, useTheme } from "@/lib/brand/components/ThemeSwitch";
import { en, LANGUAGES, type Language } from "@/lib/copy";

import { Disclosure } from "./Disclosure";
import {
  DATE_COOKIE,
  DATE_FORMATS,
  LANG_COOKIE,
  makeClock,
  parseDateFormat,
  ZONE_COOKIE,
  type DateFormat,
} from "./format";
import { useCopy, useLocale } from "./LocaleProvider";
import { LABEL } from "./StatTable";

const YEAR = 31_536_000;
/** A day after the 12th, so every sample shows which of day and month comes first. */
const SAMPLE = new Date("2026-10-31T12:00:00Z");

function readCookie(name: string): string | undefined {
  const raw = document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1);
  return raw === undefined ? undefined : decodeURIComponent(raw);
}

/** `null` removes the cookie: back to server time or the locale's own dates. */
function writeCookie(name: string, value: string | null) {
  document.cookie =
    value === null
      ? `${name}=; path=/; max-age=0; samesite=lax`
      : `${name}=${encodeURIComponent(value)}; path=/; max-age=${YEAR}; samesite=lax`;
}

/** The zones whose city name the IANA id writes without its accents, as CLDR's English names spell them
 * (Intl has no city names; issue 473). */
const ACCENTED: Record<string, string> = {
  "Africa/Lome": "Lomé",
  "Africa/Sao_Tome": "São Tomé",
  "America/Araguaina": "Araguaína",
  "America/Asuncion": "Asunción",
  "America/Bahia_Banderas": "Bahía de Banderas",
  "America/Belem": "Belém",
  "America/Bogota": "Bogotá",
  "America/Cancun": "Cancún",
  "America/Ciudad_Juarez": "Ciudad Juárez",
  "America/Cuiaba": "Cuiabá",
  "America/Curacao": "Curaçao",
  "America/Eirunepe": "Eirunepé",
  "America/Maceio": "Maceió",
  "America/Mazatlan": "Mazatlán",
  "America/Merida": "Mérida",
  "America/Santarem": "Santarém",
  "America/Sao_Paulo": "São Paulo",
  "America/St_Barthelemy": "St. Barthélemy",
  "Atlantic/Reykjavik": "Reykjavík",
  "Pacific/Noumea": "Nouméa",
};

/** "America/Sao_Paulo" → "São Paulo": the zone's own city name, enough to confirm it. */
const city = (zone: string) =>
  ACCENTED[zone] ?? (zone.split("/").pop() ?? zone).replaceAll("_", " ");

function Group({
  legend,
  columns,
  children,
}: {
  legend: string;
  columns?: 2;
  children: ReactNode;
}) {
  return (
    <fieldset className={`grid gap-1.5 ${columns === 2 ? "grid-cols-2" : ""}`}>
      <legend className={`mb-1 ${LABEL}`}>{legend}</legend>
      {children}
    </fieldset>
  );
}

/** "Español", "Русский", "日本語": each language named in itself, by Intl (browser only: the panel is
 * drawn after it opens). */
function ownName(tag: Language): string {
  const name = new Intl.DisplayNames([tag], { type: "language" }).of(tag) ?? tag;
  return name.charAt(0).toLocaleUpperCase(tag) + name.slice(1);
}

/** A native list, each language named in its own language (D48), so a viewer finds theirs without
 * reading English; with 18 languages, radios would push Theme, Times and Dates out of the panel. */
function LanguagePicker({ legend }: { legend: string }) {
  const router = useRouter();
  // The page's language as the server chose it (cookie or Accept-Language): the root's lang attribute.
  const [language, setLanguage] = useState(() => document.documentElement.lang);
  const pick = (next: string) => {
    setLanguage(next);
    writeCookie(LANG_COOKIE, next);
    router.refresh();
  };
  return (
    <label className="grid gap-1">
      <span className={LABEL}>{legend}</span>
      <select
        value={language}
        onChange={(e) => pick(e.target.value)}
        className="drawn-field min-h-11 w-full px-3"
      >
        {LANGUAGES.map((id) => (
          <option key={id} value={id} lang={id}>
            {ownName(id)}
          </option>
        ))}
      </select>
    </label>
  );
}

function Panel({ publicPage }: { publicPage: boolean }) {
  const router = useRouter();
  const locale = useLocale();
  const requestCopy = useCopy();
  const t = (publicPage ? requestCopy : en).settings;
  const theme = useTheme();
  const [zone, setZone] = useState(() => readCookie(ZONE_COOKIE) ?? null);
  const [date, setDate] = useState(() => parseDateFormat(readCookie(DATE_COOKIE)));
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const pickZone = (next: string | null) => {
    setZone(next);
    writeCookie(ZONE_COOKIE, next);
    router.refresh();
  };
  const pickDate = (next: DateFormat | null) => {
    setDate(next);
    writeCookie(DATE_COOKIE, next);
    router.refresh();
  };
  return (
    <div className="absolute right-0 z-40 mt-1 grid max-h-[75vh] w-[min(20rem,calc(100vw-2rem))] gap-3 overflow-y-auto bg-paper p-3 text-ink drawn-frame before:inset-0">
      {publicPage && <LanguagePicker legend={t.language} />}
      <Group legend={t.theme} columns={2}>
        {(["light", "dark"] as const).map((mode) => (
          <RadioField
            key={mode}
            name="theme"
            checked={theme === mode}
            onChange={() => setTheme(mode)}
            label={
              <span className="inline-flex items-center gap-1.5">
                {mode === "light" ? <Sun /> : <Moon />}
                {t[mode]}
              </span>
            }
          />
        ))}
      </Group>
      {publicPage && (
        <Group legend={t.times}>
          <RadioField
            name="tz"
            label={t.serverTime}
            checked={zone === null}
            onChange={() => pickZone(null)}
          />
          <RadioField
            name="tz"
            label={t.yourTime}
            help={city(zone ?? browserZone)}
            checked={zone !== null}
            onChange={() => pickZone(browserZone)}
          />
        </Group>
      )}
      {/* /admin writes the glossary's date words (issue 915): no order to pick there. */}
      {publicPage && (
        <label className="grid gap-1">
          <span className={LABEL}>{t.dates}</span>
          <select
            value={date ?? ""}
            onChange={(e) => pickDate(parseDateFormat(e.target.value))}
            className="drawn-field min-h-11 w-full px-3"
          >
            <option value="">
              {t.auto} · {makeClock(locale, "UTC").day(SAMPLE)}
            </option>
            {DATE_FORMATS.map((id) => (
              <option key={id} value={id}>
                {makeClock(locale, "UTC", { own: false, date: id }).day(SAMPLE)}
              </option>
            ))}
          </select>
        </label>
      )}
      {publicPage && <SignInRow label={requestCopy.site.signInFooter} />}
    </div>
  );
}

/** Below 640 px the header has no room for "Sign in" (D131): it is here, and in the footer. */
function SignInRow({ label }: { label: string }) {
  return (
    <a
      href="/w"
      className="flex min-h-11 items-center border-t border-rule pt-2 font-medium underline underline-offset-4 sm:hidden"
    >
      {label}
    </a>
  );
}

export function ViewerSettings({ publicPage = true }: { publicPage?: boolean }) {
  const [open, setOpen] = useState(false);
  const requestCopy = useCopy();
  const copy = publicPage ? requestCopy : en;
  return (
    <Disclosure
      label={copy.site.settings}
      className="group relative"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="drawn-frame-soft tint-button grid size-11 place-items-center rounded-xs group-open:bg-wax-paper/20 [&::-webkit-details-marker]:hidden">
        <Gear />
        <span className="sr-only">{copy.site.settings}</span>
      </summary>
      {open && <Panel publicPage={publicPage} />}
    </Disclosure>
  );
}
