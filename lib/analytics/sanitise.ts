// PostHog's `before_send` (D77), pure so it can be tested without a browser. Every event leaves with:
// - no query string and no hash in any URL-like property, as D36 does for Vercel's scripts (`/players?q=<name>`
//   would carry a typed name), and none of the properties the SDK reads from a query string;
// - `area` (public, workspace or admin) and, on /w/<slug>, `workspace`, read from the event's own path, so an
//   event sent during a client-side navigation never carries the previous page's area; anywhere else, no
//   `workspace`, `alliance` or desk `language` (issues 452, 1064);
// - on /w/<slug> and /admin, `section`: the page's first segment from a closed list ("home" for the root,
//   `other` for anything else), so page views answer "which tabs are used" (D115); Calendar's KvK plan,
//   caravans and garrison pages are sections of their own (issue 1064);
// - exceptions as lib/analytics/exception.ts leaves them (D115, 2026-12-05 amendment, issue 979): a fixed
//   description instead of the message, the type, our own frames' places, the other frames' kind of file, and
//   `error_source`.
import {
  cleanFrames,
  describeMessage,
  safeType,
  sourceOf,
  type IsOwn,
  type RawFrame,
} from "./exception";

export type Area = "public" | "workspace" | "admin";

type Props = Record<string, unknown>;

/** The fields of a PostHog CaptureResult this module reads. */
export interface Captured {
  event: string;
  properties: Props;
  $set?: Props;
  $set_once?: Props;
}

/** The class the /w/[slug] and /admin layouts put around their pages: everything under it is masked in replay. */
export const MASK_CLASS = "ph-mask";

/**
 * Properties posthog-js 1.444.4 reads from a query string, whatever `save_campaign_params` says: its campaign
 * and click-id parameters (also as `$session_entry_…`), and `ph_keyword` from a search engine's referrer.
 */
const FROM_QUERY =
  /^(?:\$session_entry_|\$initial_)?(?:utm_\w+|gad_source|mc_cid|gclid|gclsrc|dclid|gbraid|wbraid|fbclid|msclkid|twclid|li_fat_id|igshid|ttclid|rdt_cid|epik|qclid|sccid|oppref|bfcid|irclid|_kx|ph_keyword)$/;
const URL_LIKE = /^(?:[a-z][a-z\d+.-]*:\/\/|\/)/i;
/** `href="…"` inside `$elements_chain`, which also matches `attr__href="…"`. */
const HREF_IN_CHAIN = /(href=")([^"?#]*)[^"]*"/g;
/** The desk's and the board's pages, and /admin's (D115). */
const SECTIONS = new Set([
  "board",
  "calendar",
  "follow-up",
  "how-to",
  "import",
  "members",
  "no-access",
  "notices",
  "roll-call",
  "shots",
  "start-here",
  "thefts",
  "errors",
  "runs",
  // Issue 1064: the tabs and pages that came after D115's list.
  "insights",
  "settings",
  "plans",
  "recruit",
  "requests",
  "whats-new",
]);

/** Calendar's own pages, each a section of its own (issue 1064): `/calendar/kvk` is a KvK entry's plan. */
const CALENDAR_PAGES = new Map([
  ["kvk", "kvk-plan"],
  ["caravans", "caravans"],
  ["garrison", "garrison"],
]);

/** The URL up to its query string or hash: what a visitor typed never leaves the browser. */
export function withoutQuery(url: string): string {
  return url.split(/[?#]/, 1)[0] ?? "";
}

const sectionOf = (segment: string | undefined) =>
  !segment ? "home" : SECTIONS.has(segment) ? segment : "other";

export function areaOf(path: string): { area: Area; workspace?: string; section?: string } {
  const admin = /^\/admin(?:\/([^/]*)|$)/.exec(path);
  if (admin) return { area: "admin", section: sectionOf(admin[1]) };
  // D130: /w/invite and /w/request are a new alliance's pages, not a workspace's; nor is /w (D131).
  if (/^\/w(?:\/(?:invite|request)(?:\/|$)|$)/.test(path)) return { area: "workspace" };
  const desk = /^\/w\/([^/]+)(?:\/([^/]*)(?:\/([^/]*))?)?/.exec(path);
  if (!desk?.[1]) return { area: "public" };
  const calendar = desk[2] === "calendar" ? CALENDAR_PAGES.get(desk[3] ?? "") : undefined;
  return { area: "workspace", workspace: desk[1], section: calendar ?? sectionOf(desk[2]) };
}

function cutValue(key: string, value: unknown): unknown {
  if (typeof value !== "string") return value;
  if (key === "$elements_chain") return value.replace(HREF_IN_CHAIN, '$1$2"');
  return URL_LIKE.test(value) ? withoutQuery(value) : value;
}

function cutElements(elements: unknown): unknown {
  if (!Array.isArray(elements)) return elements;
  return elements.map((el: Props) => ({
    ...el,
    ...("attr__href" in el && { attr__href: cutValue("attr__href", el.attr__href) }),
  }));
}

/** Our own bundle's scripts: a path under /_next/static of path characters only, ending in .js. */
const OWN_SCRIPT = /^\/_next\/static(?:\/[\w.~%()[\]@+-]+)+\.m?js$/;

/** A frame's file is ours when it is one of our scripts on the page's own origin, as the browser wrote it. */
const ownOn =
  (origin: string): IsOwn =>
  (_frame, file) => {
    try {
      const url = new URL(file);
      return (
        url.origin === origin &&
        `${url.origin}${url.pathname}` === file &&
        OWN_SCRIPT.test(url.pathname)
      );
    } catch {
      return false;
    }
  };

interface ExceptionEntry {
  type?: unknown;
  value?: unknown;
  stacktrace?: { frames?: RawFrame[] };
}

function originOf(url: unknown): string {
  try {
    return typeof url === "string" ? new URL(url).origin : "";
  } catch {
    return "";
  }
}

function cutException(entry: ExceptionEntry, page: string, isOwn: IsOwn): ExceptionEntry {
  const frames = entry.stacktrace?.frames && cleanFrames(entry.stacktrace.frames, page, isOwn);
  return {
    ...entry,
    type: safeType(entry.type),
    value: describeMessage(entry.type, entry.value),
    ...(entry.stacktrace && { stacktrace: { ...entry.stacktrace, ...(frames && { frames }) } }),
  };
}

/** What the SDK copies from an exception's type and message; without a list to rebuild them from, they go. */
const EXCEPTION_TEXT = [
  "$exception_message",
  "$exception_type",
  "$exception_values",
  "$exception_types",
];

/** `$exception_list` and what the SDK copies from it, cleaned; `error_source` from every frame. */
function cutExceptions(props: Props, out: Props): void {
  const page = typeof props.$current_url === "string" ? withoutQuery(props.$current_url) : "";
  const isOwn = ownOn(originOf(page));
  const list = (props.$exception_list as ExceptionEntry[]).map((e) => cutException(e, page, isOwn));
  out.$exception_list = list;
  out.error_source = sourceOf(list.flatMap((e) => e.stacktrace?.frames ?? []));
  if ("$exception_message" in props) out.$exception_message = list[0]?.value;
  if ("$exception_type" in props) out.$exception_type = list[0]?.type;
  if ("$exception_values" in props) out.$exception_values = list.map((e) => e.value);
  if ("$exception_types" in props) out.$exception_types = list.map((e) => e.type);
}

function cutProps(props: Props): Props {
  const out: Props = {};
  for (const [key, value] of Object.entries(props)) {
    // An exception's text is rebuilt from its list below, or goes.
    if (!FROM_QUERY.test(key) && !EXCEPTION_TEXT.includes(key)) out[key] = cutValue(key, value);
  }
  if ("$elements" in props) out.$elements = cutElements(props.$elements);
  if (Array.isArray(props.$exception_list)) cutExceptions(props, out);
  return out;
}

/** `currentPath` is the page's path when the event has none of its own (replay snapshots). */
export function sanitiseEvent<T extends Captured>(event: T, currentPath: string): T {
  const own = event.properties.$pathname;
  const { area, workspace, section } = areaOf(
    withoutQuery(typeof own === "string" ? own : currentPath),
  );
  const properties = cutProps(event.properties);
  properties.area = area;
  if (workspace) properties.workspace = workspace;
  else {
    // Issue 452: off /w/<slug>, no workspace, alliance or desk language, whatever the SDK still holds (a
    // public page's view is captured before followPath unregisters them).
    delete properties.workspace;
    delete properties.alliance;
    delete properties.language;
  }
  if (section) properties.section = section;
  return {
    ...event,
    properties,
    ...(event.$set && { $set: cutProps(event.$set) }),
    ...(event.$set_once && { $set_once: cutProps(event.$set_once) }),
  };
}
