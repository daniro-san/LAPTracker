// Neutralises the roster keys that must never reach the public repository (D76) in a recorded upstream body.
// Keys stay, values become neutral of the same JSON type: numbers 0, booleans false, strings "", null stays null.
// Player names become invented ones (D76 amendment 2026-11-30, issue 779): the same player id always gets the same
// name, of the same shape (letters of the same case and script, digits, decoration kept).
// Text in, text out: bytes outside those values (spacing, 0.0 floats, key order) are left as returned.
//   stdin -> stdout:  tsx scripts/neutralise-fixture.ts < raw.json > fixtures/<kind>/<name>.json
//   in place:         tsx scripts/neutralise-fixture.ts fixtures/a.json fixtures/b.json
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const NEUTRALISED_KEYS: ReadonlySet<string> = new Set([
  "x",
  "y",
  "online",
  "last_online_at",
  "joined_at",
]);

const STRING = String.raw`"(?:[^"\\]|\\.)*"`;
// A string, and when a primitive value follows a colon, that value. Strings are consumed whole, so a key-like
// text inside a string value is never matched as a key.
const KEY_VALUE = new RegExp(
  `"((?:[^"\\\\]|\\\\.)*)"(?:(\\s*:\\s*)(null|true|false|-?[0-9][0-9.eE+-]*|${STRING}))?`,
  "g",
);

// Letters and digits are swapped within their own range, so a name keeps its case, script and length.
const RANGES: [RegExp, number, number][] = [
  [/[A-Z]/, 0x41, 26],
  [/[a-z]/, 0x61, 26],
  [/[0-9]/, 0x30, 10],
  [/[\u0400-\u042f]/, 0x410, 32],
  [/[\u0430-\u045f]/, 0x430, 32],
  [/[\u3041-\u3096]/, 0x3041, 86],
  [/[\u30a1-\u30fa]/, 0x30a1, 90],
  [/[\u0e01-\u0e2e]/, 0x0e01, 46],
  [/[\u4e00-\u9fff]/, 0x4e00, 20992],
  [/[\uac00-\ud7a3]/, 0xac00, 11172],
];

function mix(seed: number, i: number): number {
  let h = Math.imul(seed ^ Math.imul(i + 1, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The invented name for player `id` in place of `name`: each character depends on the id and its range only. */
export function inventedName(name: string, id: number): string {
  let seed = 0x811c9dc5;
  for (const c of String(id)) seed = Math.imul(seed ^ c.charCodeAt(0), 0x01000193);
  return Array.from(name, (c, i) => {
    const range = RANGES.find(([re]) => re.test(c));
    return range ? String.fromCodePoint(range[1] + (mix(seed, i) % range[2])) : c;
  }).join("");
}

/** Each player name in the body and its invented name: members, an alliance's leader, the player boards' rows. */
function playerNames(body: unknown): Map<string, string> {
  const names = new Map<string, string>();
  const add = (name: unknown, id: unknown) => {
    if (typeof name === "string" && typeof id === "number") names.set(name, inventedName(name, id));
  };
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node === null || typeof node !== "object") return;
    const o = node as Record<string, unknown>;
    add(o.nick_name, o.uid);
    add(o.nick, o.uid ?? o.player_id);
    add(o.leader_name, o.leader_id);
    if (o.alliance === false && Array.isArray(o.rows)) {
      for (const row of o.rows as Record<string, unknown>[]) add(row.name, row.id);
    }
    Object.values(o).forEach(walk);
  };
  walk(body);
  return names;
}

const NAME_KEYS: ReadonlySet<string> = new Set(["nick_name", "nick", "leader_name", "name"]);

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function neutralValue(value: string): string {
  if (value === "null") return "null";
  if (value === "true" || value === "false") return "false";
  return value.startsWith('"') ? '""' : "0";
}

export function neutraliseFixture(text: string): string {
  const names = playerNames(parsed(text));
  return text.replace(
    KEY_VALUE,
    (match, key: string, colon: string | undefined, value: string | undefined) => {
      if (colon === undefined || value === undefined) return match;
      if (NEUTRALISED_KEYS.has(key)) return `"${key}"${colon}${neutralValue(value)}`;
      const invented = NAME_KEYS.has(key) && value.startsWith('"') && names.get(JSON.parse(value));
      return invented ? `"${key}"${colon}${JSON.stringify(invented)}` : match;
    },
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = process.argv.slice(2);
  if (files.length === 0) {
    process.stdout.write(neutraliseFixture(readFileSync(0, "utf8")));
  } else {
    for (const file of files) writeFileSync(file, neutraliseFixture(readFileSync(file, "utf8")));
  }
}
