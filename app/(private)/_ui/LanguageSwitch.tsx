"use client";

// EN · PT · FR (D71): a one-year cookie, then the server renders the page again in that language. Each
// button is named "PT, Português", so the code it shows is in its name (WCAG 2.5.3, issue 585). The switch is
// on the pages with no account (sign-in, invite); signed in, the choice is in the account sheet (issue 907).
import { useRouter } from "next/navigation";

import { track } from "@/lib/analytics/events";
import { WORKSPACE_LANG_COOKIE } from "@/lib/private/cookies";
import type { WorkspaceLanguage } from "@/lib/private/dictionary";

import { LANGUAGE_CHOICES as CHOICES } from "./languages";
import { followLanguage } from "./push-client";

/** What choosing a language does, here and in the account sheet. */
export function useSwitchLanguage(current: WorkspaceLanguage) {
  const router = useRouter();
  return (id: WorkspaceLanguage) => {
    if (id !== current) track("ws_language_switched", { language: id });
    document.cookie = `${WORKSPACE_LANG_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
    // D148: this device's notifications follow the desk's language.
    if (id !== current) void followLanguage(id);
    router.refresh();
  };
}

export function LanguageSwitch({ current, label }: { current: WorkspaceLanguage; label: string }) {
  const pick = useSwitchLanguage(current);
  return (
    <div role="group" aria-label={label} className="flex items-center">
      {CHOICES.map((c, i) => (
        <span key={c.id} className="flex items-center">
          {i > 0 && <span aria-hidden="true">·</span>}
          <button
            type="button"
            lang={c.id}
            aria-label={`${c.short}, ${c.name}`}
            aria-pressed={c.id === current}
            onClick={() => pick(c.id)}
            className={`min-h-11 min-w-11 px-2 text-body-sm font-semibold tracking-wide ${
              c.id === current ? "underline decoration-2 underline-offset-4" : "opacity-80"
            }`}
          >
            {c.short}
          </button>
        </span>
      ))}
    </div>
  );
}
