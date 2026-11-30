import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { dateWords } from "../date-words";
import { fill } from "../words";
import {
  pickWorkspaceLanguage,
  WORKSPACE_DICTIONARIES,
  WORKSPACE_LANGUAGES,
  type WorkspaceLanguage,
} from "./dictionary";

describe("the workspace dictionary (D71, #305)", () => {
  it("has every English key in every desk language of the list, and no empty value (#1045)", () => {
    const keys = Object.keys(WORKSPACE_DICTIONARIES.en).sort();
    for (const language of WORKSPACE_LANGUAGES) {
      const words = WORKSPACE_DICTIONARIES[language] ?? {};
      expect(Object.keys(words).sort(), language).toEqual(keys);
      const empty = Object.entries(words).filter(([, v]) => v.trim() === "");
      expect(empty, language).toEqual([]);
    }
  });

  it("writes every time as ST and spells server time out only in a line that names ST (issue 585 batch 4)", () => {
    const FULL: Record<WorkspaceLanguage, RegExp> = {
      en: /server time/iu,
      "pt-BR": /horário do servidor/iu,
      fr: /heure du serveur/iu,
      ru: /времени? сервера/iu,
    };
    for (const [language, words] of Object.entries(WORKSPACE_DICTIONARIES)) {
      const full = FULL[language as WorkspaceLanguage];
      const values = Object.values(words);
      expect(
        values.some((v) => full.test(v)),
        language,
      ).toBe(true);
      const bare = values.filter((v) => full.test(v) && !/\bST\b/u.test(v));
      expect(bare, language).toEqual([]);
    }
    // One full term per language: never "hora do servidor" or "heure serveur".
    const stray = (language: "pt-BR" | "fr", term: RegExp) =>
      Object.values(WORKSPACE_DICTIONARIES[language]).filter((v) => term.test(v));
    expect(stray("pt-BR", /\bhora do servidor/iu)).toEqual([]);
    expect(stray("fr", /heure serveur/iu)).toEqual([]);
  });

  it("calls the end-of-day read the daily update, one word per language, never a read or a relevé (issue 585 batch 4 S2)", () => {
    // The glossary's UI word; the Raid Shield check's "reading", squad reads and a KvK's Start and End reads
    // are other things and keep their words.
    const TERM: Record<WorkspaceLanguage, RegExp> = {
      en: /\bdaily updates?\b/iu,
      "pt-BR": /\batualiza(?:ção|ções) diárias?/iu,
      fr: /\bmises? à jour quotidiennes?/iu,
      ru: /ежедневн\S* обновлени/iu,
    };
    // Forms no line may use, whatever it is about. "no reading", "not read yet" and "sem leitura" are left out:
    // the shield lines still say them.
    const OLD: Record<WorkspaceLanguage, RegExp> = {
      en: /\bdaily reads?\b|\bend-of-day reads?\b|\broster read\b|\bno read\b|\bfirst read\b|\bday’s read\b|\bnightly roster\b/iu,
      "pt-BR": /\bleituras? diárias?|\bleitura da lista\b|\bsem leitura em\b|\blista da noite\b/iu,
      fr: /\brelevés? quotidiens?|\blectures? quotidiennes?|\bmise à jour du jour\b|\blecture de la liste\b|\b(?:sans|pas de) relevé|\bliste de la nuit\b/iu,
      ru: /ежедневн\S* чтени|чтени\S* списка|ночн\S* списка/iu,
    };
    // Every line that names the daily update, in all three languages (S2 and the new-member lines): each
    // must say it with the one term, so an old form put back in any of them fails here.
    const NAMED = [
      "week.noRead",
      "me.progress.lead",
      "me.progress.early",
      "me.week.legend",
      "me.week.legendNone",
      "me.week.noRead",
      "me.week.later",
      "insights.lead",
      "insights.rules.read",
      "insights.rules.none",
      "insights.pulse.based.one",
      "insights.pulse.based.other",
      "insights.pulse.noRead",
      "insights.pulse.days.one",
      "insights.pulse.days.other",
      "insights.pulse.noReadWeek",
      "insights.effort.based.one",
      "insights.effort.based.other",
      "insights.effort.noMight",
      "insights.effort.few",
      "insights.flow.based.one",
      "insights.flow.based.other",
      "insights.tenure.based",
      "insights.tenure.start",
      "insights.kvk.waitingToday",
      "insights.kvk.waiting",
      "insights.kvk.notInReads",
      "insights.squads.based.one",
      "insights.squads.based.other",
      "status.roster.failed",
      "status.roster.late",
      "push.use.night_read",
      "push.use.night_read.help",
      "squads.todayNone",
      "followup.early",
      "pending.addHelp",
      "pending.tag",
      "pending.toMatchHelp",
      "shots.newHelp",
      "shots.pendingGroup",
    ] as const;
    for (const [language, words] of Object.entries(WORKSPACE_DICTIONARIES)) {
      const term = TERM[language as WorkspaceLanguage];
      const old = OLD[language as WorkspaceLanguage];
      const missing = NAMED.filter((k) => !term.test(words[k]));
      expect(missing, language).toEqual([]);
      expect(
        Object.values(words).filter((v) => old.test(v)),
        language,
      ).toEqual([]);
    }
  });

  it("fills every non-English line that ends a sentence with a date from the sentence or year form, at its caller (issue 585 batch 4)", () => {
    // The short form ends in "." ("nov."), so a line ending "{date}." printed "nov..". Each such line is
    // traced to the code that makes its date, and that code must be a `sentence` or `withYear` form;
    // switching one caller to `day` (or a new caller of the line) fails here.
    const ending = /\{(date|day)\}\.(\s|$)/u;
    const keys = new Set(
      WORKSPACE_LANGUAGES.filter((l) => l !== "en").flatMap((language) =>
        Object.entries(WORKSPACE_DICTIONARIES[language])
          .filter(([, text]) => ending.test(text))
          .map(([key]) => key),
      ),
    );
    expect([...keys].sort()).toEqual(Object.keys(SENTENCE_CALLERS).sort());
    const source = sourceFiles();
    const flat = (text: string) => text.replace(/\s+/gu, " ");
    for (const [key, links] of Object.entries(SENTENCE_CALLERS)) {
      // A plural line may be named by its stem ("insights.flow.based") or by its form.
      const refs = [`"${key}"`, `"${key.replace(/\.(one|other)$/u, "")}"`];
      const callers = [...source]
        .filter(([, text]) => refs.some((ref) => text.includes(ref)))
        .map(([file]) => file);
      expect(callers.length, key).toBeGreaterThan(0);
      for (const file of callers)
        expect(
          links.map(([f]) => f),
          `${key}: a caller not traced here`,
        ).toContain(file);
      for (const [file, code] of links)
        expect(flat(source.get(file) ?? ""), `${key} in ${file}`).toContain(flat(code));
    }
    // Why: the short form doubles the dot, the sentence form does not.
    const pt = dateWords("pt-BR", "Etc/GMT+2");
    const text = WORKSPACE_DICTIONARIES["pt-BR"]["deletion.banner"];
    expect(fill(text, { date: pt.day("2026-11-20") })).toContain("..");
    expect(fill(text, { date: pt.withYear("2026-11-20") })).not.toContain("..");
  });
});

/** Each line that ends a sentence with a date: every file on the way from its caller to its date form. */
const DELETION_FORM: [string, string] = [
  "app/(private)/_ui/Frame.tsx",
  'return dateWords(language, "UTC").withYear(at);',
];
const SENTENCE_CALLERS: Record<string, [string, string][]> = {
  "delete.asked": [
    [
      "app/(private)/_ui/WorkspaceDataForm.tsx",
      'fill(t["delete.asked"], { date: props.deletionDate })',
    ],
    [
      "app/(private)/w/[slug]/settings/page.tsx",
      "deletionDate: access.purgeAfter ? deletionDate(access.purgeAfter, language)",
    ],
    DELETION_FORM,
  ],
  "deletion.banner": [
    ["app/(private)/_ui/Frame.tsx", "const date = deletionDate(purgeAfter, props.language);"],
    DELETION_FORM,
  ],
  "deletion.board": [
    ["app/(private)/_ui/Frame.tsx", "const date = deletionDate(purgeAfter, props.language);"],
    DELETION_FORM,
  ],
  "followup.reason.kvk": [
    [
      "app/(private)/_ui/follow-up-groups.ts",
      'fill(t["followup.reason.kvk"], { date: dateWords(f.language, f.zone).sentence(kvkDay) })',
    ],
  ],
  "garrison.enemyCarried": [
    ["app/(private)/_ui/GarrisonEnemy.tsx", "{ date: props.carriedFrom }"],
    [
      "app/(private)/w/[slug]/calendar/garrison/page.tsx",
      "carriedFrom={view.carriedFrom && calendarDates(language).sentence(view.carriedFrom)}",
    ],
  ],
  "insights.flow.based.one": [
    ["lib/private/insights-words.ts", "{ n: flow.reads, date: dates.sentence(flow.since) }"],
  ],
  "insights.flow.based.other": [
    ["lib/private/insights-words.ts", "{ n: flow.reads, date: dates.sentence(flow.since) }"],
  ],
  "invite.expires": [
    [
      "app/(private)/w/(onboarding)/invite/page.tsx",
      'fill(t["invite.expires"], { date: dateWords(language, "UTC").sentence(view.expiresAt),',
    ],
  ],
  "notices.picture.keptBy": [
    ["app/(private)/_ui/NoticePictureKept.tsx", "date: props.kept.on,"],
    ["app/(private)/_ui/notice-pages.ts", "on: words.sentence(kept.at)"],
  ],
  "notices.pictures.one": [
    ["app/(private)/_ui/PicturesDue.tsx", 'dateWords(language, "UTC").sentence(day);'],
    ["app/(private)/_ui/PicturesDue.tsx", "const date = dayOf(first.after, props.language);"],
  ],
  "shots.draft.kept": [
    [
      "app/(private)/w/[slug]/shots/[id]/page.tsx",
      "date: dayOf(language).sentence(view.expiresAt),",
    ],
  ],
  "shots.draft.keptPasted": [
    [
      "app/(private)/w/[slug]/shots/[id]/page.tsx",
      "date: dayOf(language).sentence(view.expiresAt),",
    ],
  ],
  "thefts.reopened": [
    ["app/(private)/_ui/theft-data.ts", "day: f.sentence(last.changedAt),"],
    ["app/(private)/w/[slug]/thefts/page.tsx", "sentence: words.sentence,"],
  ],
};

/** The app's own source under app/ and lib/, tests and dictionaries left out: path → text. */
function sourceFiles(): Map<string, string> {
  const files = new Map<string, string>();
  for (const root of ["app", "lib"])
    for (const entry of readdirSync(root, { recursive: true, encoding: "utf8" })) {
      const file = `${root}/${entry}`;
      if (!/\.tsx?$/u.test(file) || /\.test\.ts$|\/dictionary[^/]*\.ts$/u.test(file)) continue;
      files.set(file, readFileSync(file, "utf8"));
    }
  return files;
}

describe("pickWorkspaceLanguage", () => {
  it("takes the switch's cookie over the browser's languages", () => {
    expect(pickWorkspaceLanguage("fr", "pt-BR,pt;q=0.9")).toBe("fr");
  });

  it("takes the workspace's default over the browser's languages, and the cookie over the default (issue 438)", () => {
    expect(pickWorkspaceLanguage(undefined, "pt-BR", "fr")).toBe("fr");
    expect(pickWorkspaceLanguage("en", "pt-BR", "fr")).toBe("en");
  });

  it("reads Portuguese from the browser as pt-BR", () => {
    expect(pickWorkspaceLanguage(undefined, "pt-BR,pt;q=0.9")).toBe("pt-BR");
  });

  it("reads a regional French as French", () => {
    expect(pickWorkspaceLanguage(undefined, "fr-CA")).toBe("fr");
  });

  it("falls back to English for a language the workspace is not written in", () => {
    expect(pickWorkspaceLanguage(undefined, "de-DE,ja;q=0.5")).toBe("en");
  });

  it("ignores a cookie that is not one of the three languages", () => {
    expect(pickWorkspaceLanguage("es", "fr")).toBe("fr");
  });

  it("finds nothing for object-prototype names in the header", () => {
    expect(pickWorkspaceLanguage(undefined, "__proto__,constructor")).toBe("en");
  });
});
