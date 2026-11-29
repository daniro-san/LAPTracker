"use client";

// The header's account button and its sheet (issue 907), on the desk and the members' board: who is signed
// in, the language, the theme (the public site's `theme` cookie, so one choice applies everywhere) and, last
// and apart from the rest, Sign out. The button shows the open language's code. `children` are the officer's
// own rows (Your settings, Alliance settings): the server passes them on the desk only, so a member's page
// never carries them.
import { useState, type KeyboardEvent, type ReactNode } from "react";

import { Person } from "@/lib/brand/components/Person";
import { RadioField } from "@/lib/brand/components/RadioField";
import { Sheet } from "@/lib/brand/components/Sheet";
import { Moon, setTheme, Sun, useThemeChoice } from "@/lib/brand/components/ThemeSwitch";
import type { WorkspaceLanguage } from "@/lib/private/dictionary";

import type { AccountWords } from "./account-words";
import { LANGUAGE_CHOICES, LANGUAGE_CODE, LANGUAGE_NAME } from "./languages";
import { useSwitchLanguage } from "./LanguageSwitch";
import { sheetWords } from "./sheet-words";
import { SignOutButton } from "./SignOutButton";

const LEGEND = "mb-1 font-semibold";

/**
 * A radio that saves when it is chosen and when it is tapped, or Space is pressed on it, while selected: the
 * saved choice can be another one (a language the workspace or the browser picked, another tab's choice). A
 * selected radio fires no change, and Chromium and Safari ignore Space on it. Each way saves once: a change
 * starts on a radio that is not selected, so its click saves nothing more; the key's own click is stopped.
 */
const savingRadio = (checked: boolean, save: () => void) => ({
  checked,
  onChange: save,
  onClick: () => {
    if (checked) save();
  },
  onKeyUp: (e: KeyboardEvent) => {
    if (!checked || e.key !== " ") return;
    e.preventDefault();
    save();
  },
});

function LanguageChoice({ t, language }: { t: AccountWords; language: WorkspaceLanguage }) {
  const choose = useSwitchLanguage(language);
  // Shows the tap at once; the page follows when the server has rendered it again.
  const [picked, setPicked] = useState(language);
  return (
    <fieldset className="mt-4 grid gap-1.5">
      <legend className={LEGEND}>{t["lang.aria"]}</legend>
      {LANGUAGE_CHOICES.map((c) => (
        <RadioField
          key={c.id}
          name="ws-language"
          {...savingRadio(picked === c.id, () => {
            setPicked(c.id);
            choose(c.id);
          })}
          label={<span lang={c.id}>{c.name}</span>}
        />
      ))}
    </fieldset>
  );
}

/** Light, dark, or the device's own setting (no cookie). */
function ThemeChoice({ t }: { t: AccountWords }) {
  const choice = useThemeChoice();
  const options = [
    { mode: null, label: t["profile.theme.system"], wide: true },
    { mode: "light", label: t["profile.theme.light"], icon: <Sun /> },
    { mode: "dark", label: t["profile.theme.dark"], icon: <Moon /> },
  ] as const;
  return (
    <fieldset className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5em),1fr))] gap-1.5">
      <legend className={LEGEND}>{t["profile.theme"]}</legend>
      {options.map((o) => (
        <div key={o.mode ?? "system"} className={"wide" in o ? "col-span-full" : undefined}>
          <RadioField
            name="ws-theme"
            {...savingRadio(choice === o.mode, () => setTheme(o.mode))}
            label={
              <span className="inline-flex items-center gap-1.5">
                {"icon" in o && o.icon}
                {o.label}
              </span>
            }
          />
        </div>
      ))}
    </fieldset>
  );
}

/**
 * A row that opens a page. The open sheet has a history entry of its own (sheet-close.ts): the page takes its
 * place, so Back from the page needs one press, not two. A new-tab click stays the browser's.
 */
export function AccountLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        window.location.replace(href);
      }}
      className="tint-button flex min-h-11 items-center justify-between gap-3 px-2 py-2 font-medium"
    >
      {children}
      <span aria-hidden="true">›</span>
    </a>
  );
}

export function AccountSheet(props: {
  slug: string;
  t: AccountWords;
  language: WorkspaceLanguage;
  /** Beside the button from 640. Null in an officer's preview of the board, which names no officer and has
   * no Sign out (D105). */
  name: string | null;
  /** "Signed in as …" or "Previewing as a member", made on the server. */
  who: string;
  /** The alliance in full: "LNK · Lantern Keep"; the header has its tag only. */
  alliance: string;
  /** The officer's rows, on the desk only. */
  children?: ReactNode;
}) {
  const { slug, t, language, name } = props;
  const [open, setOpen] = useState(false);
  const code = LANGUAGE_CODE[language];
  // What the button shows ("Ana PT") is in its name, in that order (WCAG 2.5.3).
  const label = [t["account.title"], name, code, LANGUAGE_NAME[language]].filter(Boolean);
  const signOut = { label: t["shell.signOut"], ask: t["shell.signOutAsk"], stay: t["shell.stay"] };
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={label.join(", ")}
        onClick={(e) => {
          // Safari does not focus a tapped button, and the sheet gives the focus back to what had it.
          e.currentTarget.focus();
          setOpen(true);
        }}
        className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 px-1 text-body-sm font-semibold"
      >
        <Person />
        {name && (
          <>
            <span className="hidden max-w-48 truncate sm:inline">{name}</span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
          </>
        )}
        <span>{code}</span>
      </button>
      {open && (
        <Sheet
          labelledBy="account-title"
          onCancel={() => setOpen(false)}
          title={t["account.title"]}
          words={sheetWords(t)}
        >
          <p className="font-medium">{props.who}</p>
          {props.alliance && <p className="text-body-sm text-ink/75">{props.alliance}</p>}
          <LanguageChoice t={t} language={language} />
          <ThemeChoice t={t} />
          {props.children && (
            <div className="mt-4 divide-y divide-rule border-y border-rule">{props.children}</div>
          )}
          {name !== null && (
            <div className="mt-6">
              <SignOutButton slug={slug} words={signOut} />
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}
