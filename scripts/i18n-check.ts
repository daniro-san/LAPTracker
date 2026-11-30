// Translation freshness (D48; the desk, issue 1045), a step of `pnpm check`. Two sets of words: the public
// pages (English in lib/copy.ts, each language in lib/i18n/<tag>.ts) and the Officers' Desk with the members'
// board (English and every language of lib/desk-languages.ts in lib/private/dictionary*.ts). Each language
// keeps, per key, the hash of the English text it was translated from (the set's stamps file). A key is
// missing (not translated), stale (English changed since, or never stamped), extra (not in English) or
// broken (placeholders differ).
//   tsx scripts/i18n-check.ts          report; exit 1 if any language of either set needs work
//   tsx scripts/i18n-check.ts --todo   the work as JSON, per set, for the translate-copy skill
//   tsx scripts/i18n-check.ts --stamp  mark every translated key fresh against today's English; run only
//                                      after the translators updated every key --todo listed
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

import { en } from "../lib/copy";
import { DESK_LANGUAGES } from "../lib/desk-languages";
import { TRANSLATIONS } from "../lib/i18n";
import { WORKSPACE_DICTIONARIES } from "../lib/private/dictionary";

type Tree = { readonly [key: string]: string | Tree };

interface WordSet {
  /** The English, the source of every translation. */
  english: Tree;
  languages: { tag: string; tree: Tree }[];
  stampsPath: (tag: string) => string;
  /** Where a key's text lives, for the translator: files under `dir` that name it. */
  dir?: string;
}

const SETS: Record<"public" | "desk", WordSet> = {
  public: {
    english: en,
    languages: Object.entries(TRANSLATIONS).map(([tag, t]) => ({ tag, tree: t as Tree })),
    stampsPath: (tag) => `lib/i18n/${tag}.stamps.json`,
  },
  desk: {
    english: WORKSPACE_DICTIONARIES.en,
    // `?? {}`: a language just added to the list, with no dictionary yet, is all missing.
    languages: DESK_LANGUAGES.filter((tag) => tag !== "en").map((tag) => ({
      tag,
      tree: (WORKSPACE_DICTIONARIES[tag] as Tree | undefined) ?? {},
    })),
    stampsPath: (tag) => `lib/private/stamps/${tag}.json`,
    dir: "lib/private",
  },
};

/** `{ "status.next": "Next update at {time}" }`. */
function flat(tree: Tree, path = ""): Map<string, string> {
  return new Map(
    Object.entries(tree).flatMap(([key, value]) => {
      const at = path ? `${path}.${key}` : key;
      return typeof value === "string" ? [[at, value] as const] : [...flat(value, at)];
    }),
  );
}

const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 8);
const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join(" ");

function readStamps(path: string): Record<string, string> {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Record<string, string>) : {};
}

interface Work {
  missing: string[];
  stale: string[];
  extra: string[];
  broken: string[];
}

function audit(set: WordSet, tag: string, translation: Tree): Work {
  const english = flat(set.english);
  const mine = flat(translation);
  const stamps = readStamps(set.stampsPath(tag));
  const work: Work = { missing: [], stale: [], extra: [], broken: [] };
  for (const [key, text] of english) {
    const value = mine.get(key);
    if (value === undefined) work.missing.push(key);
    else if (placeholders(value) !== placeholders(text)) work.broken.push(key);
    else if (stamps[key] !== hash(text)) work.stale.push(key);
  }
  work.extra = [...mine.keys()].filter((key) => !english.has(key));
  return work;
}

/** The desk's dictionary files and their text, read once for `files` in the todo. */
function sources(dir: string): [string, string][] {
  return readdirSync(dir)
    .filter((f) => /^dictionary.*\.ts$/.test(f) && !f.endsWith(".test.ts"))
    .map((f) => [`${dir}/${f}`, readFileSync(`${dir}/${f}`, "utf8")]);
}

/** Per language: the English of every key to (re)translate, the current translation, and where it lives. */
function todoOf(set: WordSet) {
  const english = flat(set.english);
  const files = set.dir ? sources(set.dir) : [];
  const where = (key: string) =>
    files.filter(([, text]) => text.includes(`"${key}"`)).map(([f]) => f);
  return Object.fromEntries(
    set.languages.flatMap(({ tag, tree }) => {
      const { missing, stale, broken } = audit(set, tag, tree);
      const keys = [...missing, ...stale, ...broken];
      if (keys.length === 0) return [];
      const mine = flat(tree);
      const entries = keys.map((key) => [
        key,
        {
          en: english.get(key),
          current: mine.get(key),
          ...(set.dir ? { files: where(key) } : {}),
        },
      ]);
      return [[tag, Object.fromEntries(entries)]];
    }),
  );
}

function stamp(set: WordSet) {
  const english = flat(set.english);
  for (const { tag, tree } of set.languages) {
    const mine = flat(tree);
    const stamps = Object.fromEntries(
      [...english].filter(([key]) => mine.has(key)).map(([key, text]) => [key, hash(text)]),
    );
    writeFileSync(set.stampsPath(tag), `${JSON.stringify(stamps, null, 2)}\n`);
  }
}

const mode = process.argv[2];

if (mode === "--todo") {
  const todo = Object.fromEntries(
    Object.entries(SETS).flatMap(([name, set]) => {
      const work = todoOf(set);
      return Object.keys(work).length > 0 ? [[name, work]] : [];
    }),
  );
  console.log(JSON.stringify(todo, null, 2));
} else if (mode === "--stamp") {
  for (const set of Object.values(SETS)) stamp(set);
  const count = Object.values(SETS).reduce((n, set) => n + set.languages.length, 0);
  console.log(`i18n: stamped ${count} languages`);
} else {
  let failed = false;
  for (const [name, set] of Object.entries(SETS)) {
    const report = set.languages
      .map(({ tag, tree }) => ({ tag, work: audit(set, tag, tree) }))
      .filter(({ work }) => Object.values(work).some((keys) => keys.length > 0));
    const prefix = name === "public" ? "i18n" : `i18n ${name}`;
    if (report.length === 0) {
      console.log(`${prefix}: ${set.languages.length} languages up to date with English`);
      continue;
    }
    failed = true;
    for (const { tag, work } of report) {
      const parts = Object.entries(work)
        .filter(([, keys]) => keys.length > 0)
        .map(([kind, keys]) => `${kind} ${keys.join(", ")}`);
      console.error(`${prefix} ${tag}: ${parts.join("; ")}`);
    }
    const source =
      name === "public" ? "lib/copy.ts" : "the desk's English (lib/private/dictionary*.ts)";
    console.error(
      `${prefix}: ${report.length} language(s) out of date with ${source}. Run the translate-copy skill (.claude/skills/translate-copy/SKILL.md).`,
    );
  }
  if (failed) process.exit(1);
}
