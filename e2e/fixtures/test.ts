// The suite's `test` (issue 477): every page in a test runs behind two guards, checked when the test ends.
// 1. No request leaves this machine: any other host is aborted and fails the test.
// 2. No private roster field reaches a page it may not (CLAUDE.md "Roster fields", D71): every HTML, JSON and
//    RSC answer is searched for the seed's sentinels (e2e/fixtures/seed.ts) and for the private fields'
//    names used as keys (`online` is a boolean with no sentinel value: its key is what can be seen, and so
//    is `daily_honor`'s, whose seeded value is its cap). Public pages and the members' board show none.
//    A workspace's desk shows only its own alliance's: joined_at, daily quest points, coins and donations on
//    its pages (CLAUDE.md: the desk may; the Members copy for a spreadsheet carries joined_at; D71 keeps x, y,
//    online and last_online_at out of copies; the export ZIP holds none of the fields, D125), and the map position and last online only in an
//    officer's member card (/api/w/<slug>/members/<uid>, read when the card opens). The KvK map's two desk
//    answers (Insights, and its API's ?part=card) may also hold two things, which are taken out before the
//    scan: the exact list of centres (D163: the other alliance's one), and the own side's last online as its
//    sheet writes it, with its weekday. Any other number where an alliance's places are (`placeOf`) is a leak,
//    there too: a member's place (the seeded event rows have none) or an average. The member's own page
//    (/w/<slug>/board/me) shows their own quest points, coins and donations (D142). No answer carries the
//    photo URL, and a private answer of one seeded workspace never names another's members. The D76
//    exception (alliance aggregates of the daily fields on public pages) is for OWN_ALLIANCE_ID only, which
//    the seed has no rows of, so no public answer here may carry them.
import {
  test as base,
  expect,
  type BrowserContext,
  type Locator,
  type Page,
  type Request,
  type Response,
} from "@playwright/test";

import { compactLarge } from "../../lib/compact";
import { errorsCopy } from "../../lib/copy-errors";
import { clockShift, shiftDate } from "../clock";
import { BASE_URL } from "../env";
import {
  ALLIANCES,
  AVATAR_SENTINEL,
  centreOn,
  kvksOf,
  LAST_ONLINE,
  seededAt,
  SENTINELS,
  SQUARES,
  TOKENS,
  WORKSPACES,
  type Side,
} from "./seed";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);
const HOST = new URL(BASE_URL).hostname;
const SIDES = ["a", "b"] as const;

/**
 * A sentinel standing alone, not inside a longer number or word (a chunk name such as "x2088y"). A comma
 * before it still counts, so the second of a `[x,y]` pair or a CSV column is seen, and so does an escape
 * such as `\t` in a JSON string (a tab-separated copy row).
 */
const alone = (re: string) => new RegExp(`(?<!(?<!\\\\)[\\w.])${re}(?![\\w])`);
/** What may be between a figure's thousands, as printed ("713,579", "713 579", "3.917"). */
const SEPARATOR = "[,.\\s\\u00a0\\u202f]?";
/** A figure as sent or as printed. */
const figure = (n: number) => alone(String(n).replace(/\B(?=(\d{3})+$)/g, SEPARATOR));
/**
 * Any number in the alliance's thousand whose hundreds are `hundreds`, with or without decimals. X or Y, also
 * any divided by 1,000 ("713579.1025") or with an exponent ("7.13579e+8"), which has no hundreds to tell them.
 */
const square = (side: Side, hundreds: string) => {
  const digits = String(SQUARES[side]);
  const thousands = digits.replace(/(?=\d{3}$)/, SEPARATOR);
  const whole = `${thousands}${SEPARATOR}[${hundreds}]\\d{2}`;
  const divided = `${thousands}[.,]\\d+`;
  const exponent = `${digits[0]}[.,]${digits.slice(1)}\\d*e\\+?8`;
  return alone(`(?:${whole}|${divided}|${exponent})`);
};
/** Both alliances' last online fall on 29 February, which the card prints without the year (EN, PT, FR, RU). */
const FORMATTED_LAST_ONLINE = /\bFeb 29\b|\b29 Feb\b|\b29 de fev|\b29 févr|\b29 февр/i;

/** A private field's name as a key, in JSON or in the escaped RSC payload inside the HTML. */
const KEYS: [string, RegExp][] = [
  ["online", /\\?"online\\?"\s*:/],
  ["last_online_at", /\\?"(last_online_at|lastOnlineAt)\\?"\s*:/],
  ["joined_at", /\\?"(joined_at|joinedAt)\\?"\s*:/],
  ["avatar_url", /\\?"(avatar_url|avatarUrl)\\?"\s*:/],
  ["daily_tech", /\\?"(daily_tech|dailyTech)\\?"\s*:/],
  ["daily_honor", /\\?"(daily_honor|dailyHonor)\\?"\s*:/],
];

function sentinelPatterns(side: Side): [string, RegExp][] {
  const s = SENTINELS[side];
  return [
    // Any member's square, and any average of members' squares (`placeOf`).
    ["x", square(side, "0-2")],
    ["y", square(side, "3-9")],
    ["last_online_at", alone(s.lastOnline.slice(0, 4))],
    ["joined_at", alone(s.joined.slice(0, 4))],
    ["active", figure(s.active)],
    ["daily_tech", figure(s.tech)],
  ];
}

/** The daily fields: on the desk (CLAUDE.md), and on the member's own page (D142). */
const DAILY_FIELDS = ["active", "daily_tech", "daily_honor"];

const slugOf = (side: Side) => ALLIANCES[side].slug;

/** D187: a war room shows its own members' places only after its officer asked (`?members=1`). */
const asksPlaces = (path: string, slug: string, search: URLSearchParams) =>
  new RegExp(`^/w/${slug}/war-room/\\d+$`).test(path) && search.get("members") === "1";

/**
 * The fields an answer from `path` may carry, and whose they are (null: any alliance's); none for any other
 * path.
 */
function allowedAt(
  path: string,
  search: URLSearchParams,
): { side: Side | null; fields: string[] } | null {
  // The public alliance page's Members tab shows every member's daily fields, nothing else private (D76
  // amendment 2026-11-28); its Joins & leaves tab (`?tab=moves`, as the page reads it) and its /history page
  // show none.
  if (/^\/alliances\/\d+$/.test(path)) {
    return search.get("tab") === "moves" ? null : { side: null, fields: DAILY_FIELDS };
  }
  // The public player page shows the player's own quest points (issue 824), not their coins or tech.
  if (/^\/players\/\d+$/.test(path)) return { side: null, fields: ["active"] };
  for (const side of SIDES) {
    const slug = slugOf(side);
    if (new RegExp(`^/api/w/${slug}/members/\\d+$`).test(path)) {
      return { side, fields: ["x", "y", "online", "last_online_at", "joined_at", ...DAILY_FIELDS] };
    }
    // D142: the member's own figures, for the link's uid only. Every member of an alliance has the same
    // seeded figures, so whose they are is not told apart here; another alliance's still is.
    if (path === `/w/${slug}/board/me`) return { side, fields: DAILY_FIELDS };
    // D177: the alliance link's page shows the board's week and notices only: no private roster field.
    if (path === `/w/${slug}/link`) return { side, fields: [] };
    // The export ZIP's files (D125 "Never in it"): no private roster field at all, the desk's own included.
    if (path === `/api/w/${slug}/data-export`) return { side, fields: [] };
    // The desk's pages and answers.
    if (new RegExp(`^(/api)?/w/${slug}(/|$)`).test(path) && !path.startsWith(`/w/${slug}/board`)) {
      const places = asksPlaces(path, slug, search) ? ["x", "y"] : [];
      return { side, fields: [...places, "joined_at", ...DAILY_FIELDS] };
    }
  }
  return null;
}

/** Whose desk's KvK map the answer holds: Insights itself, its API's card, or a map plan with the other
 * alliances' centres (issue 1093); null for any other answer. */
function mapAt(path: string, search: URLSearchParams): Side | null {
  const holds = (side: Side) =>
    path === `/w/${slugOf(side)}/insights` ||
    new RegExp(`^/w/${slugOf(side)}/plans/\\d+$`).test(path) ||
    (path === `/api/w/${slugOf(side)}/insights/kvk-map` && search.get("part") === "card");
  return SIDES.find(holds) ?? null;
}

/** Whether the answer is a war room (D187): its map holds each accepted alliance's centre, the own one too. */
const roomAt = (path: string) =>
  SIDES.some((side) => new RegExp(`^/w/${slugOf(side)}/war-room/\\d+$`).test(path));

/**
 * `body` of a war room without the centres it may hold, so all the rest is still scanned: the list of the
 * newest roster's centres (one alliance in, or both, in tag order; plain or escaped JSON), and each centre as
 * its line under the map prints it ("X 713045, Y 713412").
 */
function withoutRoomCentres(body: string): string {
  const [a, b] = SIDES.map((side) => centreOn(side, "9999-12-31"));
  const lists = [[a], [b], [a, b]].flatMap((centres) => {
    const list = `"clusters":${JSON.stringify(centres)}`;
    return [list, list.replaceAll('"', '\\"')];
  });
  const lines = [a, b].map((c) => `X ${Math.round(c?.x ?? 0)}, Y ${Math.round(c?.y ?? 0)}`);
  return [...lists, ...lines].reduce((text, part) => text.replaceAll(part, "(centre)"), body);
}

/**
 * `body` of `side`'s KvK map without the two things that only it may hold, so all the rest is still scanned:
 * the whole list of centres it sends for a seeded KvK (plain or escaped JSON), exactly the other alliance's
 * one; and the own side's last online day with its weekday (`LAST_ONLINE`).
 */
function withoutMapParts(side: Side, body: string): { squares: string; days: string } {
  const other: Side = side === "a" ? "b" : "a";
  // The KvKs' days, and the newest roster's (a map plan's centres, issue 1093).
  const days = [...kvksOf(seededAt()).map(({ day }) => day), "9999-12-31"];
  const lists = days.flatMap((day) => {
    const list = `"clusters":${JSON.stringify([centreOn(other, day)])}`;
    return [list, list.replaceAll('"', '\\"')];
  });
  return {
    squares: lists.reduce((text, list) => text.replaceAll(list, "(centre)"), body),
    days: LAST_ONLINE[side].reduce((text, day) => text.replaceAll(day, "(own day)"), body),
  };
}

/** Every check: what it reports, its pattern, the field it stands for, and whose value it is (none: anyone's). */
const CHECKS: { label: string; re: RegExp; field: string; side?: Side }[] = [
  ...SIDES.flatMap((side) =>
    sentinelPatterns(side).map(([field, re]) => ({ label: `${side}.${field}`, re, field, side })),
  ),
  { label: "last_online_at (as printed)", re: FORMATTED_LAST_ONLINE, field: "last_online_at" },
  ...KEYS.map(([field, re]) => ({ label: `${field} (as a key)`, re, field })),
];

/** Which private fields of whose show in `body`, an answer from `url`. */
export function leaksIn(url: string, body: string): string[] {
  const { pathname: path, searchParams } = new URL(url);
  const allowed = allowedAt(path, searchParams);
  const map = mapAt(path, searchParams);
  const mayCarry = (field: string, side?: Side) =>
    !!allowed?.fields.includes(field) &&
    (side === undefined || allowed.side === null || side === allowed.side);
  const { squares, days } = map
    ? withoutMapParts(map, body)
    : { squares: roomAt(path) ? withoutRoomCentres(body) : body, days: body };
  // On a war room (the one desk page that draws the engraved castle and cities in its HTML), an SVG path's
  // drawing (`d="M290 43l67 17…"`) holds bare numbers that are no field; places are still looked for in it.
  const drawn = !roomAt(path)
    ? body
    : body.replace(/\sd="[MmLlHhVvCcSsQqTtAaZz\d\s,.-]*"/g, ' d=""');
  const textFor = (c: (typeof CHECKS)[number]) => {
    if (c.field === "x" || c.field === "y") return squares;
    return c.re === FORMATTED_LAST_ONLINE ? days : drawn;
  };
  const found = CHECKS.filter((c) => !mayCarry(c.field, c.side) && c.re.test(textFor(c))).map(
    (c) => c.label,
  );
  if (body.includes(AVATAR_SENTINEL)) found.unshift("avatar_url");
  return [...found, ...otherMembersIn(path, body)];
}

/** On one seeded workspace's private path, every other seeded workspace's member names found in `body`. */
function otherMembersIn(path: string, body: string): string[] {
  const own = WORKSPACES.find((w) => new RegExp(`^(/api)?/w/${w.slug}(/|$)`).test(path));
  if (!own) return [];
  return WORKSPACES.filter((w) => w !== own)
    .flatMap((w) => w.names)
    .filter((name) => body.includes(name));
}

/** The byte each windows-1252 character stands for. */
const BYTES = new Map(
  [...new TextDecoder("windows-1252").decode(Uint8Array.from({ length: 256 }, (_, n) => n))].map(
    (char, byte) => [char, byte],
  ),
);

/**
 * The text of an RSC answer. It names no charset, so the browser gives its UTF-8 read as windows-1252 ("29
 * fÃ©vr"), where no accent, "·" or no-break space can be found: read as UTF-8 again. A text that was not
 * read that way stays as it is.
 */
export function rscText(text: string): string {
  const bytes = Array.from(text, (char) => BYTES.get(char));
  if (bytes.some((byte) => byte === undefined)) return text;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bytes as number[]));
  } catch {
    return text;
  }
}

const SCANNED = /text\/html|application\/json|text\/x-component/;

/**
 * Adds the session cookie of `side`'s officer or member, as a sign-in through Discord would (D131); `name`
 * puts the token under another cookie name, as a forged cookie would; `token` sends another seeded session
 * (one a test ends, or another workspace's under that workspace's `name`).
 */
export async function signIn(
  context: BrowserContext,
  side: Side,
  tier: "officer" | "member",
  name = `__Host-lap_ws.${ALLIANCES[side].slug}`,
  token: string = TOKENS[side][tier],
) {
  await context.addCookies([
    {
      name,
      value: token,
      // A domain, not a url: Playwright drops Secure from a cookie given an http url, and a __Host- cookie
      // without Secure is refused.
      domain: HOST,
      path: "/",
      secure: true,
      httpOnly: true,
      sameSite: "Lax",
    },
    // The first-use steps (D73) and the desk language, as a returning officer has them.
    { name: "lap_ws_intro", value: "1", domain: HOST, path: "/" },
    { name: "lap_ws_lang", value: "en", domain: HOST, path: "/" },
  ]);
}

/**
 * `text` is on screen inside `locator` as rendered: innerText, so CSS-hidden exact figures do not count, with
 * any run of white space for a space and any case (labels are upper-cased by CSS).
 */
export const sees = (locator: Locator, text: string) =>
  expect(locator).toContainText(
    new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"), "i"),
    { useInnerText: true },
  );

/** The titles of the app's error boundary, not-found page and database-down page, and the generic failure line. */
const ERROR_SCREENS = new RegExp(
  [...Object.values(errorsCopy).map((e) => e.title), "Something went wrong"]
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|"),
);

/** No error screen on the page: the app's error boundary, the not-found page, the database-down line. */
export async function noError(page: Page) {
  await expect(page.getByText(ERROR_SCREENS)).toHaveCount(0);
}

/** Raid prep's one count (issue 910): its Shield marks not marked, ✗ and ✓, as the page says them. */
export const prepCount = (todo: number, no: number, yes: number) =>
  `${todo} not marked · ${no} without a shield · ${yes} shielded`;

/** The header's account button (issue 907): its name starts with "Account". */
export const accountButton = (page: Page) =>
  page.getByRole("banner").getByRole("button", { name: /^Account, / });

/** Opens the account sheet once its button is hydrated. */
export async function openAccount(page: Page): Promise<Locator> {
  await hydrated(accountButton(page));
  await accountButton(page).click();
  const sheet = page.getByRole("dialog", { name: "Account" });
  await expect(sheet).toBeVisible();
  return sheet;
}

/** The desk's frame for an alliance: its tag in the header, and no error screen. */
export async function deskFrame(page: Page, a: { tag: string }) {
  await expect(page.getByRole("banner").getByText(a.tag, { exact: true })).toBeVisible();
  await noError(page);
}

/** Opens the week's "Earlier this week (n)" fold (issue 911) when the page has one: what it holds depends
 * on the run's weekday. */
export async function openEarlier(page: Page) {
  const fold = page.locator("summary").filter({ hasText: /^Earlier this week/ });
  if ((await fold.count()) > 0) await fold.click();
}

/** Opens the fold above the Members list (issue 1150: the read's source, the alliance week, the check-in line
 * and the labels), whose summary is the week and the "as of" time. */
export async function openMembersLead(page: Page) {
  await page.locator("main summary").filter({ hasText: /^Week: / }).click();
}

/**
 * Waits until React has hydrated `target` (it then carries React's props key): a tap on a server-drawn button
 * before hydration does nothing. Not `networkidle`: the desk's read status bar polls (D141).
 */
export const hydrated = (target: Locator) =>
  expect
    .poll(() => target.evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps$"))))
    .toBe(true);

/**
 * Runs `action` (a tap that saves), then waits until the page's refresh of `path` (router.refresh, an RSC
 * answer) has come in whole: a reload or a new page cut short would leave that answer unread by the guards.
 */
export async function savedAndRefreshed(page: Page, path: string, action: () => Promise<void>) {
  const refreshed = page.waitForResponse(
    (r) => new URL(r.url()).pathname === path && r.request().headers()["rsc"] === "1",
  );
  await action();
  await (await refreshed).finished();
}

/**
 * Runs `step` (a tap, a Back), then waits for the page's own answer from `path` that it starts (a refresh, a
 * navigation, a read; not a link's prefetch) and until the guards have read it: once the page is left, an
 * answer still being read cannot be, even one that had arrived in whole.
 */
export async function answered(page: Page, guards: Guards, path: string, step: () => Promise<unknown>) {
  const answer = page.waitForResponse(
    (r) => new URL(r.url()).pathname === path && !r.request().headers()["next-router-prefetch"],
  );
  await step();
  await answer;
  await guards.readAll();
}

/**
 * How every test leaves a page (#936, #969): `go` (a reload, a goto, a Back) runs only once the guards have
 * read every answer they have received, so none is cut off unread ("unreadable answer"). The answer of the
 * step before is waited for first (`answered`), so it is among them.
 */
export async function leave(guards: Guards, go: () => Promise<unknown>) {
  await guards.readAll();
  await go();
}

/**
 * Taps a feed's "Show more" (Home's Recent activity) until `item` is listed: the tests' own writes are newer
 * than the seed's rows, so a seeded line may be on a later page.
 */
export async function showMoreUntil(feed: Locator, item: Locator) {
  const more = feed.getByRole("button", { name: "Show more" });
  while ((await item.count()) === 0) {
    const shown = await feed.getByRole("listitem").count();
    await hydrated(more);
    await more.click();
    await expect.poll(() => feed.getByRole("listitem").count()).toBeGreaterThan(shown);
  }
}

/** A figure of 1,000 or more as the pages write it (lib/compact, D78). */
export const big = (n: number) => compactLarge(n, "en-GB");

/**
 * What a test can ask of the guards: `readAll` waits until every page request so far has ended and every
 * answer has been read, again while new ones start (a prefetch can start the moment another ends, #936).
 */
export interface Guards {
  readAll(): Promise<void>;
}

export const test = base.extend<{ guards: Guards }>({
  guards: [
    async ({ context }, use) => {
      // On another date (E2E_DATE), the browser's clock moves with the run's other clocks.
      if (clockShift() !== 0) await context.addInitScript(shiftDate, clockShift());
      const outbound: string[] = [];
      const leaks: string[] = [];
      const reads: Promise<void>[] = [];
      await context.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (LOCAL_HOSTS.has(url.hostname)) return route.continue();
        outbound.push(url.host);
        return route.abort("blockedbyclient");
      });
      const scan = (response: Response) => {
        // A redirect has no body to read.
        if (response.status() >= 300 && response.status() < 400) return;
        const type = response.headers()["content-type"] ?? "";
        if (!SCANNED.test(type)) return;
        const url = response.url();
        reads.push(
          response.text().then(
            (text) => {
              const body = type.startsWith("text/x-component") ? rscText(text) : text;
              leaks.push(...leaksIn(url, body).map((l) => `${l} in ${url}`));
            },
            // An answer that could not be read could not be checked either.
            () => {
              leaks.push(`unreadable answer ${url}`);
            },
          ),
        );
      };
      context.on("response", scan);
      // The page's own requests (documents, fetches) until each ends, answered, failed or cut off.
      const ends: Promise<void>[] = [];
      const open = new Map<Request, () => void>();
      const started = (request: Request) => {
        if (!/^(document|fetch|xhr)$/.test(request.resourceType())) return;
        ends.push(new Promise((done) => open.set(request, done)));
      };
      const ended = (request: Request) => open.get(request)?.();
      context.on("request", started);
      context.on("requestfinished", ended);
      context.on("requestfailed", ended);
      await use({
        async readAll() {
          let seen = -1;
          while (seen !== reads.length + ends.length) {
            seen = reads.length + ends.length;
            await Promise.all([...ends, ...reads]);
          }
        },
      });
      context.off("request", started);
      context.off("requestfinished", ended);
      context.off("requestfailed", ended);
      context.off("response", scan);
      await Promise.all(reads);
      expect(outbound, "requests that left this machine").toEqual([]);
      expect(leaks, "private roster fields in an answer").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** A name inside Unicode isolates, as isolate() writes it into a label or a line (a RegExp source). */
export const isolated = (name: string) => `\\u2068?${name}\\u2069?`;

/** A label that starts with `prefix` and a name, the name inside Unicode isolates (isolate(), <bdi>). */
export const labelled = (prefix: string, name: string) => new RegExp(`^${prefix}\\u2068?${name}\\u2069?`);
