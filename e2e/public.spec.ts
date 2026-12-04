// The public pages (issue 477): the home ledger, the alliance list, a player page, and an event's ledger with
// the member-change mark (D69 amendment) and its split. No sign-in. Every expected figure is computed from the
// seed's own rows (e2e/fixtures/seed.ts) and written with the pages' formatter (`big`, lib/compact); none
// depends on the day the suite runs.
import type { Locator, Page } from "@playwright/test";

import {
  ALLIANCES,
  boardOf,
  calendarOf,
  changedAtLastEvent,
  eventTotals,
  FILLERS,
  intervalParts,
  lastRosterDay,
  memberChange,
  memberUid,
  rosterOf,
  sampleTimes,
  seededAt,
  shown,
  stayersGain,
  type Side,
} from "./fixtures/seed";
import { OPPONENT } from "./fixtures/seed-kvk";
import { LIVE_ALLIANCES, LIVE_EVENT, liveTimes } from "./fixtures/seed-live";
import { answered, big, expect, hydrated, leave, noError, sees, test } from "./fixtures/test";

const A = ALLIANCES.a;
const lastEvent = calendarOf(seededAt()).events[1] as string;
const MINUS = "−";
const pct = (part: number, whole: number) => `${((part / whole) * 100).toFixed(1)}%`;

/** The page scrolls sideways when its content is wider than the window. */
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

/** No error screen, and no empty state where the seed put data. */
async function noErrorOrEmpty(page: Page) {
  await noError(page);
  await expect(page.getByText(/fills after tonight|No events yet/)).toHaveCount(0);
}

/** An alliance's row of the event ledger: the list item holding its link. */
const ledgerRow = (page: Page, a: { tag: string; name: string }): Locator =>
  page
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: `[${a.tag}] ${a.name}`, exact: true }) });

/** The two workspaces' rows on the last event's ledger: rank, End might and kills, the changes, members. */
async function seededLedger(page: Page) {
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: shown(lastEvent, "en-GB", { weekday: "long", day: "numeric", month: "long" }),
    }),
  ).toBeVisible();
  for (const [side, rank, members] of [
    ["a", 1, "11 = 0 · +1 joined · −1 left"],
    ["b", 2, "8 = 0"],
  ] as [Side, number, string][]) {
    const [start, end] = [eventTotals(side, "before"), eventTotals(side, "after")];
    const row = ledgerRow(page, ALLIANCES[side]);
    const fell = start.might - end.might;
    await sees(row, `#${rank}`);
    await sees(
      row,
      `Might ${big(end.might)} ▼ ${MINUS}${big(fell)} (${MINUS}${pct(fell, start.might)})`,
    );
    // D173: the kills change is what the members on both rosters gained, with no percent.
    await sees(row, `Kills ${big(end.kills)} ▲ +${big(stayersGain(side))}`);
    await sees(row, `Members ${members}`);
  }
  // The ledger names each alliance once; "Server kills by time" below it links the same tags per member.
  const tags = { name: /^\[(LNK|MSH|IRT|MNW|GLW)\]/ };
  const inKills = await page
    .getByRole("region", { name: "Server kills by time" })
    .getByRole("link", tags)
    .count();
  await expect(page.getByRole("link", tags)).toHaveCount(5 + inKills);
}

test("the home page shows the last event's ledger with the seeded figures", async ({
  page,
  guards,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Server 325 · Event Ledger" }),
  ).toBeVisible();
  await seededLedger(page);
  // The same page as /events/[id]: the server-wide Kills by time is on `/` too.
  await expect(page.getByRole("region", { name: "Server kills by time" })).toBeVisible();
  await noErrorOrEmpty(page);
  expect(await sideways(page)).toBe(false);
  // `/` is the Ledger tab and has no breadcrumb (issue 1065).
  const tab = (name: string) =>
    page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name });
  await expect(tab("Ledger")).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toHaveCount(0);
  // ... and so is its link preview card, the one /events/<id> carries (issue 830).
  const card = page.locator('meta[property="og:image"]');
  const url = (await card.getAttribute("content")) ?? "";
  const id = /\/img\/card\/event\/(\d+)$/.exec(url)?.[1];
  expect(id).toBeTruthy();
  await leave(guards, () => page.goto(`/events/${id}`));
  await expect(card).toHaveAttribute("content", url);
  // The same event opened from Events marks Events and links back to the list (issue 1065).
  await expect(tab("Events")).toHaveAttribute("aria-current", "page");
  await expect(tab("Ledger")).not.toHaveAttribute("aria-current", "page");
  const crumb = page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Events" });
  await expect(crumb).toHaveAttribute("href", "/events");
  expect((await crumb.boundingBox())?.height).toBeGreaterThanOrEqual(44);
});

test("an event's results are one tap from the first screen (#939)", async ({ page }) => {
  await page.goto("/");
  const results = page.getByRole("navigation", { name: /^(KvK|Event) results$/ });
  const kills = results.getByRole("link", { name: "Kills by time" });
  const box = await kills.boundingBox();
  expect((box?.y ?? Infinity) + (box?.height ?? 0)).toBeLessThanOrEqual(
    page.viewportSize()?.height ?? 0,
  );
  expect(box?.height).toBeGreaterThanOrEqual(44);
  await hydrated(kills);
  await kills.click();
  await expect(page.getByRole("heading", { name: "Server kills by time" })).toBeInViewport();
});

/** The target's top is below the sticky site header's bottom: the header does not cover it. */
async function clearOfHeader(page: Page, target: Locator) {
  const header = await page.getByRole("banner").boundingBox();
  const box = await target.boundingBox();
  expect(box?.y ?? -1).toBeGreaterThanOrEqual((header?.y ?? 0) + (header?.height ?? Infinity));
}

test("the results row's sections land clear of the sticky header (#900)", async ({ page }) => {
  await page.goto("/");
  const results = page.getByRole("navigation", { name: /^(KvK|Event) results$/ });
  for (const [link, heading] of [
    ["Kills by time", "Server kills by time"],
    ["Biggest changes", "Biggest changes in this event"],
  ] as const) {
    const tap = results.getByRole("link", { name: link });
    await hydrated(tap);
    await tap.click();
    const target = page.getByRole("heading", { name: heading });
    await expect(target).toBeInViewport();
    await clearOfHeader(page, target);
  }
});

test("a KvK's results row opens with the KvK matchup, which lands clear of the header (#977)", async ({
  page,
}) => {
  await page.goto("/events/2");
  const results = page.getByRole("navigation", { name: /^KvK (results|so far)$/ });
  const first = results.getByRole("link").first();
  await expect(first).toHaveText(/KvK matchup/);
  await hydrated(first);
  await first.click();
  const target = page.getByRole("heading", { level: 2, name: "KvK matchup" });
  await expect(target).toBeInViewport();
  await clearOfHeader(page, target);
});

test("Jump to my alliance lands the row clear of the header and the ledger's column names (#1161)", async ({
  page,
}) => {
  const mine = FILLERS.at(-1)?.unionId ?? 0;
  await page.addInitScript((id) => localStorage.setItem("lap.myAlliance", String(id)), mine);
  await page.goto("/");
  const jump = page.getByRole("link", { name: /^↓?\s*My alliance/ });
  await hydrated(jump);
  await jump.click();
  const row = page.locator(`#alliance-${mine}`);
  await expect(row).toBeInViewport();
  // Once the scroll has settled, the row's top against the lowest edge of what stays on top: the site header
  // and, from 640 px, the column names over the rows.
  const gap = await row.evaluate(async (el) => {
    for (let y = -1; y !== window.scrollY;) {
      y = window.scrollY;
      await new Promise((done) => setTimeout(done, 150));
    }
    const covers = [document.querySelector("header"), el.closest("ul")?.previousElementSibling]
      .map((c) => c?.getBoundingClientRect())
      .filter((r) => r && r.height > 0)
      .map((r) => r?.bottom ?? 0);
    return { scrolled: window.scrollY, gap: el.getBoundingClientRect().top - Math.max(...covers) };
  });
  expect(gap.scrolled).toBeGreaterThan(0);
  expect(gap.gap).toBeGreaterThanOrEqual(0);
});

test("on a KvK, Biggest changes opens on Kills ▲, its word shown at every width (#900)", async ({
  page,
}) => {
  await page.goto("/");
  const kills = page.getByRole("tab", { name: /^Kills/ });
  await expect(kills).toHaveAttribute("aria-selected", "true");
  await expect(kills.getByText("Kills", { exact: true })).toBeVisible();
});

test("a ledger row's Per-member kills link opens that alliance's members by kills gained (#900)", async ({
  page,
  guards,
}) => {
  await page.goto("/");
  const link = page.getByRole("link", { name: "Per-member kills" }).first();
  await hydrated(link);
  const path = new URL((await link.getAttribute("href")) ?? "", page.url()).pathname;
  await answered(page, guards, path, () => link.click());
  await expect.poll(() => new URL(page.url()).searchParams.get("sort")).toBe("killsDelta");
  const members = page.getByRole("heading", { name: "Members", exact: true });
  await expect(members).toBeInViewport();
  await clearOfHeader(page, members);
});

test("Kills by time's name search changes the page in place, and the address is the link to share (#939)", async ({
  page,
  guards,
}) => {
  await page.goto("/");
  const kills = page.getByRole("region", { name: "Server kills by time" });
  const name =
    (await kills.getByRole("listitem").first().getByRole("link").first().textContent()) ?? "";
  const documents: string[] = [];
  page.on("request", (r) => {
    if (r.resourceType() === "document") documents.push(r.url());
  });
  // Lost if the browser loads a new document.
  await page.evaluate(() => Object.assign(window, { samePage939: true }));
  const field = kills.getByRole("searchbox", { name: "Search members" });
  await hydrated(field);
  await field.fill(name);
  await answered(page, guards, "/", () => kills.getByRole("button", { name: "Search" }).click());
  await expect.poll(() => new URL(page.url()).searchParams.get("kills_q")).toBe(name);
  await expect(kills.getByText(`Search members: ${name}`)).toBeVisible();
  expect(documents).toEqual([]);
  expect(await page.evaluate(() => "samePage939" in window)).toBe(true);
  // The same address opened anew shows the same search.
  await leave(guards, () => page.reload());
  await expect(kills.getByText(`Search members: ${name}`)).toBeVisible();
});

test("the alliance list shows yesterday's ranks board", async ({ page }) => {
  await page.goto("/alliances");
  await expect(page.getByRole("heading", { level: 1, name: "All alliances" })).toBeVisible();
  await expect(
    page.getByText(
      `Ranks board of ${shown(lastRosterDay(), "en-GB", { day: "numeric", month: "short" })}`,
    ),
  ).toBeVisible();
  const tracked = page.getByRole("region", { name: "Read every day (5)" });
  await expect(tracked.getByRole("listitem")).toHaveCount(5);
  for (const [n, a] of [ALLIANCES.a, ALLIANCES.b].entries()) {
    const b = boardOf(n);
    const row = tracked
      .getByRole("listitem")
      .filter({ has: page.getByRole("link", { name: `[${a.tag}] ${a.name}` }) });
    await sees(row, `#${b.rank}`);
    await sees(row, `Might ${big(b.might)} Kills ${big(b.kills)}`);
  }
  await noErrorOrEmpty(page);
  expect(await sideways(page)).toBe(false);
});

test("a player page's head shows the newest read's figures and links the alliance's page", async ({
  page,
}) => {
  await page.goto(`/players/${memberUid("a", 0)}`);
  await expect(page.getByRole("heading", { level: 1, name: A.names[0] as string })).toBeVisible();
  const figures = page.locator("main dl").first();
  const newest = rosterOf("a", 0);
  await sees(figures, `Might ${big(newest.might)}`);
  await sees(figures, `Kills ${big(newest.kills)}`);
  await sees(figures, "Rank R5");
  await sees(figures, "Level 25");
  const alliance = figures.getByRole("link", { name: `[${A.tag}] ${A.name}` });
  await expect(alliance).toHaveAttribute("href", `/alliances/${A.unionId}`);
  await noErrorOrEmpty(page);
  expect(await sideways(page)).toBe(false);
});

test("a preset badge is the build's file or the route's answer, and a photo's answer names no source (D182)", async ({
  page,
}) => {
  // `pnpm build` writes the files (scripts/badges.ts); the suite's own `next build` does not, so a badge without a
  // file falls back to its route, which cannot reach the tracker here: its bodyless 404, never Next's 404 page.
  for (let id = 101; id <= 110; id++) {
    const badge = await page.request.get(`/img/badge/${id}`);
    if (badge.status() === 200) {
      expect(badge.headers()["content-type"]).toBe("image/png");
      expect(badge.headers()["cache-control"]).toBe(
        "public, max-age=31536000, s-maxage=31536000, immutable",
      );
      // IHDR: the width is the big-endian word at byte 16.
      expect((await badge.body()).readUInt32BE(16)).toBe(80);
    } else {
      expect(badge.status()).toBe(404);
      expect(badge.headers()["cache-control"]).toBe("public, max-age=300");
      expect((await badge.body()).byteLength).toBe(0);
    }
  }
  expect((await page.request.get("/img/badge/111")).status()).toBe(404);

  const photo = await page.request.get(`/img/avatar/${memberUid("a", 0)}`);
  expect(photo.status()).toBe(200);
  expect(photo.headers()["content-type"]).toMatch(/^image\//);
  expect(Object.values(photo.headers()).join(" ")).not.toMatch(/globallap|https?:\/\//);
});

test("a player page's History tab keeps day by day under the growth card", async ({ page }) => {
  await page.goto(`/players/${memberUid("a", 0)}?range=7d`);
  await expect(page.getByRole("heading", { level: 2, name: "Growth" })).toBeVisible();
  await expect(page.getByRole("link", { name: "7d" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 2, name: "History" })).toBeVisible();
  const days = page.locator("section#days");
  await expect(days.getByRole("heading", { level: 2 })).toBeVisible();
  await expect(days.locator("li").first()).toBeVisible();
});

test("a player's might chart names a reading under it at a step, and the address keeps it (D158)", async ({
  page,
}) => {
  await page.goto(`/players/${memberUid("a", 0)}`);
  await expect(page.getByRole("heading", { level: 1, name: A.names[0] as string })).toBeVisible();
  const progress = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: "Growth" }) });
  // What was Daily progress is in the growth card: the 7-day comparison and the events' note.
  await sees(progress, `Typical [${A.tag}] member`);
  await sees(progress, "Might often drops in war events.");
  // The first readout in the card is the might chart's; it starts on the newest reading, the last daily read.
  const line = progress.locator("p[aria-live]").first();
  const day = shown(lastRosterDay(), "en-GB", { day: "numeric", month: "short" });
  await expect(line).toHaveText(`${day} · ${big(rosterOf("a", 0).might)}`);
  const [earlier, later] = [
    progress.getByRole("button", { name: "Earlier" }).first(),
    progress.getByRole("button", { name: "Later" }).first(),
  ];
  await hydrated(earlier);
  await expect(later).toBeDisabled();
  expect((await earlier.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  const newest = (await line.textContent()) ?? "";
  await earlier.click();
  await expect(line).not.toHaveText(newest);
  await expect(later).toBeEnabled();
  const stepped = (await line.textContent()) ?? "";
  await expect(page).toHaveURL(/#at-growth-power-\d+$/);
  // Back to the page (a reload here) shows the same reading. The range links' prefetches finish first, so the
  // guard reads every answer (a reload would cut them off unread); the public player page does not poll.
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(line).toHaveText(stepped);
  await page.waitForLoadState("networkidle");
});

test("an event's ledger marks the change that members who joined or left moved, and splits it", async ({
  page,
}) => {
  await page.goto("/events/2");
  await seededLedger(page);
  // Only Lantern Keep's members changed: one mark on its Might and one on its Kills, none elsewhere.
  const marks = page.locator("summary:visible", {
    hasText: "Includes member changes: show the split",
  });
  await expect(marks).toHaveCount(2);
  const might = ledgerRow(page, A).locator("details", {
    hasText: "Includes member changes: show the split, Might",
  });
  await hydrated(might);
  await might.locator("summary").click();
  const split = might.locator("dl");
  await expect(split).toBeVisible();
  const line = (term: string) =>
    split.locator("div").filter({ has: page.getByRole("term").getByText(term) });
  const total = eventTotals("a", "after").might - eventTotals("a", "before").might;
  const { joined, left } = memberChange("a");
  await sees(line("Total"), `${MINUS}${big(total)}`);
  await sees(line("Came in with 1 who joined"), `+${big(joined)}`);
  await sees(line("Went with 1 who left"), `${MINUS}${big(left)}`);
  await sees(line("Without them"), `${MINUS}${big(total - joined + left)}`);
  // Escape closes it again.
  await page.keyboard.press("Escape");
  await expect(split).toBeHidden();
  // D173: beside the kills gain, the * splits Total kills' change, starting with what the stayers gained.
  const kills = ledgerRow(page, A).locator("details", {
    hasText: "Includes member changes: show the split, Kills",
  });
  await kills.locator("summary").click();
  const totalKills = eventTotals("a", "after").kills - eventTotals("a", "before").kills;
  const killsLine = (term: string) =>
    kills.locator("dl div").filter({ has: page.getByRole("term").getByText(term) });
  await sees(killsLine("Gained by members in both readings"), `+${big(stayersGain("a"))}`);
  await sees(killsLine("Change in Total kills"), `+${big(totalKills)}`);
  await page.keyboard.press("Escape");
  await noErrorOrEmpty(page);
  expect(await sideways(page)).toBe(false);
});

test("an event with a KvK opponent shows both servers at the Start and from Start to End (D152)", async ({
  page,
}) => {
  await page.goto("/events/2");
  const section = page.getByRole("region", { name: "KvK matchup" });
  await expect(section.getByRole("heading", { level: 2, name: "KvK matchup" })).toBeVisible();
  // Both sides read 2 alliances, so each compares its top 2.
  await sees(section, `Server 325 vs server ${OPPONENT.server} · top 2 alliances each`);
  const sum = (rows: readonly (readonly [number, number])[], i: 0 | 1) =>
    rows.reduce((t, r) => t + r[i], 0);
  const start = OPPONENT.alliances.flatMap((a) => a.start);
  const end = OPPONENT.alliances.flatMap((a) => a.end);
  const ours = eventTotals("a", "before").might + eventTotals("b", "before").might;
  const mightChange = `${MINUS}${big(sum(start, 0) - sum(end, 0))}`;
  const killsGained = `+${big(sum(end, 1) - sum(start, 1))}`;
  const width = page.viewportSize()?.width ?? 0;
  if (width < 640 || width >= 1280) {
    // In a narrow column each part is one table: a row per measure, ours then theirs side by side (D158); a
    // phone's, or from 1280 the ledger's margin column (#1172). Each side's note is a line under its table.
    const table = (name: string) => section.getByRole("table", { name, exact: true });
    const row = (name: string, measure: string) =>
      table(name)
        .getByRole("row")
        .filter({ has: page.getByRole("rowheader", { name: measure, exact: true }) });
    const note = (text: string) =>
      section.getByText(new RegExp(`^Server ${OPPONENT.server}: .*${text}$`));
    await sees(table("KvK matchup"), `Server ${OPPONENT.server}`);
    await expect(note("2 of 2 alliances read")).toBeVisible();
    await sees(row("KvK matchup", "Might"), `Might ${big(ours)} ${big(sum(start, 0))}`);
    await sees(row("KvK matchup", "Kills"), big(sum(start, 1)));
    await sees(row("KvK matchup", "Members with 60M+ might"), "1 of 4");
    await expect(note("2 of 2 alliances counted · 4 members in both readings")).toBeVisible();
    await sees(row("Start to End", "Might change"), mightChange);
    await sees(row("Start to End", "Kills gained"), killsGained);
  } else {
    const card = (name: string) => section.getByRole("group", { name, exact: true });
    const theirStart = card(`Server ${OPPONENT.server}`);
    await sees(theirStart, `Might ${big(sum(start, 0))}`);
    await sees(theirStart, `Kills ${big(sum(start, 1))}`);
    await sees(theirStart, "2 of 2 alliances read");
    await sees(theirStart, "Members with 60M+ might 1 of 4");
    await sees(card("Server 325"), `Might ${big(ours)}`);
    const theirChange = card(`Server ${OPPONENT.server} · Start to End`);
    await sees(theirChange, "2 of 2 alliances counted");
    await sees(theirChange, `Might change ${mightChange}`);
    await sees(theirChange, `Kills gained ${killsGained}`);
  }
  await noErrorOrEmpty(page);
  expect(await sideways(page)).toBe(false);
});

test("tapping a ledger row's joined count opens the alliance's member list with exactly those members", async ({
  page,
}) => {
  await page.goto("/events/2");
  const joined = changedAtLastEvent("a", "joined");
  await ledgerRow(page, A)
    .getByRole("link", { name: `+${joined.length} joined`, exact: true })
    .click();
  await expect(page).toHaveURL(/\/events\/2\/alliances\/\d+\?show=joined#members$/);
  await expect(page.getByRole("heading", { level: 1, name: `[${A.tag}] ${A.name}` })).toBeVisible();
  const list = page.getByRole("region", { name: "Members" });
  await expect(list.getByRole("button", { name: `Joined (${joined.length})` })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await sees(list, `${joined.length} shown`);
  await expect(list.getByRole("listitem")).toHaveCount(joined.length);
  for (const name of joined) {
    await expect(list.getByRole("link", { name, exact: true })).toBeVisible();
  }
  // Tapping the chip again shows everyone (both rosters together: every seeded name), and the address drops
  // the filter.
  await list.getByRole("button", { name: `Joined (${joined.length})` }).click();
  await expect(page).toHaveURL(/\/events\/2\/alliances\/\d+#members$/);
  await expect(list.getByRole("listitem")).toHaveCount(A.names.length);
  await noErrorOrEmpty(page);
  expect(await sideways(page)).toBe(false);
});

test("an event's alliance page reads Biggest changes, Members, then Across events, with no empty section (#901)", async ({
  page,
}) => {
  await page.goto(`/events/2/alliances/${A.unionId}`);
  await expect(page.getByRole("heading", { level: 1, name: `[${A.tag}] ${A.name}` })).toBeVisible();
  // The statement is on the alliance page; Standing over time has too few daily reads here, so it is hidden.
  await expect(page.locator("main h2")).toHaveText([
    "Biggest changes in this event",
    "Members",
    "Across events",
  ]);
  // Biggest changes leaves out the tag the title already shows.
  await expect(page.locator(`#movers li`).first()).not.toContainText(`[${A.tag}]`);
  expect(await sideways(page)).toBe(false);
});

test("the alliance page's split opens Joined again after the list went back to All", async ({
  page,
}) => {
  await page.goto(`/events/2/alliances/${A.unionId}`);
  const joined = changedAtLastEvent("a", "joined");
  const list = page.getByRole("region", { name: "Members" });
  const chip = list.getByRole("button", { name: `Joined (${joined.length})` });
  const split = page.locator("details", {
    hasText: "Includes member changes: show the split, Might",
  });
  // The split's "Came in with" line links to this same page, so the list is not remounted by it.
  const openJoined = async () => {
    await hydrated(split);
    await split.locator("summary").click();
    await split.getByRole("link", { name: `Came in with ${joined.length} who joined` }).click();
    await expect(page).toHaveURL(/\?show=joined#members$/);
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    await expect(list.getByRole("listitem")).toHaveCount(joined.length);
  };
  await openJoined();
  await chip.click();
  await expect(list.getByRole("listitem")).toHaveCount(A.names.length);
  await openJoined();
  for (const name of joined) {
    await expect(list.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await noErrorOrEmpty(page);
});

/** Kills as the pulse writes them: exact under 1,000, compact above. */
const killsText = (n: number) => (n < 1000 ? n.toLocaleString("en-GB") : big(n));

/**
 * The first event's samples (seed.ts): the interval the readouts start on (the first of the busiest two),
 * its time span on the server clock, and its kills by alliance.
 */
function busiestInterval() {
  const times = ["10:00", ...sampleTimes()];
  // D173: only member lists give kills gained, and the fillers' rows have none, so only the two sides count.
  const counted = (i: number) =>
    intervalParts(i).filter(
      (p) => p.unionId === ALLIANCES.a.unionId || p.unionId === ALLIANCES.b.unionId,
    );
  const totals = sampleTimes().map((_, i) => counted(i).reduce((a, p) => a + p.kills, 0));
  const pairs = totals.slice(0, -1).map((t, i) => t + (totals[i + 1] as number));
  const i = pairs.indexOf(Math.max(...pairs));
  const parts = counted(i);
  const [from, to] = [times[i] as string, times[i + 1] as string];
  // The Start reads both workspaces' alliances and the three fillers; the split names the ones it left out.
  const all = [ALLIANCES.a, ALLIANCES.b, ...FILLERS];
  return {
    i,
    from,
    to,
    span: `${from}–${to}`,
    parts,
    total: parts.reduce((a, p) => a + p.kills, 0),
    leftOut: all.filter((x) => !parts.some((p) => p.unionId === x.unionId)),
  };
}

/** `scope` shows one interval's kills by alliance, its total, how many it counts and what it left out. */
async function seesSplit(scope: Locator, b: ReturnType<typeof busiestInterval>) {
  for (const p of b.parts) {
    const row = scope.getByRole("listitem").filter({ hasText: `[${p.tag}] ${p.name}` });
    await sees(row, killsText(p.kills));
  }
  await sees(scope, `Each bar: the alliance's share of these ${killsText(b.total)} kills.`);
  await sees(scope, `${killsText(b.total)} kills gained in ${b.span}`);
  expect(b.leftOut).toHaveLength(FILLERS.length);
  await sees(scope, `${b.parts.length} of ${b.parts.length + b.leftOut.length} alliances counted`);
  const out = b.leftOut.map((x) => `[${x.tag}] ${x.name}`).join(", ");
  // D173: an alliance left out is not in the total; the fillers have no member lists (issue 1124).
  await sees(scope, `Alliances with missing or unknown figures, not counted here: ${out}`);
}

/** The path over the server pulse's interval split, naming the interval. */
async function seesPath(scope: Locator, b: ReturnType<typeof busiestInterval>) {
  await seesSplit(scope, b);
  const path = scope.getByRole("navigation", { name: "Where you are in this chart" });
  await sees(path, b.span);
  return path;
}

const scrollOf = (page: Page) => page.evaluate(() => window.scrollY);
/** The window has not moved: the card stays where it was (Back keeps the scroll position). */
const stays = (page: Page, y: number) =>
  expect.poll(async () => Math.abs((await scrollOf(page)) - y)).toBeLessThanOrEqual(2);

test("the server pulse opens an interval's kills by alliance, which add up to it, and Back keeps the place (D158 rule 7 (b))", async ({
  page,
  guards,
}) => {
  const b = busiestInterval();
  await page.goto("/events/1");
  const pulse = page.getByRole("region", { name: "Server pulse" });
  await expect(pulse).toBeVisible();
  await noError(page);
  // The readout starts on the busiest interval; the link under it opens that interval's split.
  const open = pulse.getByRole("link", { name: `${b.span} by alliance ›` });
  await hydrated(open);
  expect((await open.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await open.scrollIntoViewIfNeeded();
  const y = await scrollOf(page);
  await open.click();
  await expect(page).toHaveURL(`/events/1?interval=${b.i}#live-pulse`);
  const path = await seesPath(pulse, b);
  await expect(pulse.getByRole("button", { name: "Earlier" })).toHaveCount(0);
  await stays(page, y);
  // Back, a 44 px step on the path, gives the interval bars again at the same place.
  const back = path.getByRole("link", { name: "All intervals" });
  expect((await back.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await answered(page, guards, "/events/1", () => back.click());
  await expect(page).toHaveURL("/events/1#live-pulse");
  await expect(path).toHaveCount(0);
  await expect(open).toBeVisible();
  await stays(page, y);
  // The address keeps the level: a link to it opens the split.
  await leave(guards, () => page.goto(`/events/1?interval=${b.i}`));
  await seesSplit(page.getByRole("region", { name: "Server pulse" }), b);
});

test("the fight clock opens a slot's kills by alliance under its strip, each alliance linked to its members by kills, and Close keeps the place (issue 903)", async ({
  page,
  guards,
}) => {
  const b = busiestInterval();
  // The slot's start on the server clock, in minutes from midnight: the strips line up on it.
  const [h, m] = b.span.split("–")[0]?.split(":").map(Number) as [number, number];
  const minute = h * 60 + m;
  await page.goto("/events/fight-clock");
  await expect(page.getByRole("heading", { level: 1, name: "Server fight clock" })).toBeVisible();
  await noError(page);
  const row = page.locator("#clock-1");
  // The readout starts on the first event's busiest slot, and the seed's running event (seed-live.ts) is listed
  // first: a tap on event 1's own column moves the readout there, and its link comes under the strip.
  const column = row.locator("[data-at]").filter({ hasText: `${b.span}:` });
  await hydrated(column);
  await column.click();
  const open = row.getByRole("link", { name: `${b.span} by alliance ›` });
  await hydrated(open);
  expect((await open.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await open.scrollIntoViewIfNeeded();
  const y = await scrollOf(page);
  await open.click();
  await expect(page).toHaveURL(`/events/fight-clock?event=1&at=${minute}#clock-1`);
  await seesSplit(row, b);
  // The strip stays above the detail, and no path repeats the page's title.
  await expect(row.locator("[data-at]").first()).toBeVisible();
  await expect(row.getByRole("navigation")).toHaveCount(0);
  await stays(page, y);
  const top = b.parts.reduce((a, p) => (p.kills > a.kills ? p : a));
  await expect(
    row.getByRole("link", { name: new RegExp(`\\[${top.tag}\\] ${top.name}`) }),
  ).toHaveAttribute("href", `/events/1/alliances/${top.unionId}?sort=killsDelta#members`);
  const close = row.getByRole("link", { name: "Close" });
  expect((await close.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await answered(page, guards, "/events/fight-clock", () => close.click());
  await expect(page).toHaveURL("/events/fight-clock#clock-1");
  await expect(close).toHaveCount(0);
  await expect(open).toBeVisible();
  await stays(page, y);
  await leave(guards, () => page.goto(`/events/fight-clock?event=1&at=${minute}`));
  await seesSplit(page.locator("#clock-1"), b);
});

test("a running event says so far, as of when, and shows who leads in kills since a chosen time (#931)", async ({
  page,
}) => {
  const times = liveTimes(seededAt());
  const at = (i: number) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Etc/GMT+2",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(times[i] as Date);
  const [read, older] = LIVE_ALLIANCES;
  await page.goto("/");
  const selector = page.locator("header details", { hasText: LIVE_EVENT.name });
  await hydrated(selector);
  await selector.locator("summary").click();
  await selector.getByRole("link", { name: LIVE_EVENT.name }).click();
  await expect(page.getByRole("heading", { level: 2, name: LIVE_EVENT.name })).toBeVisible();

  // Heathcote leads since the Start, on an older reading whose time stands beside its figure.
  const soFar = `So far, as of ${at(4)} server time · since Start (${at(0)})`;
  await expect(page.getByText(soFar).first()).toBeVisible();
  // The next reading is named, or due: the suite can reach the next slot's time while it runs.
  await expect(page.getByText(/(next reading|reading due) \d\d:\d\d/).first()).toBeVisible();
  await expect(page.getByText(`Older readings: ${older.tag}\u00a0${at(3)}`).first()).toBeVisible();
  const row = ledgerRow(page, older).last();
  await sees(row, `As of ${at(3)} server time`);
  // D173: it missed the newest reading, so its kills gained to it are unknown, never its own older change.
  await sees(row, `Kills ${big(older.kills[3])} —`);

  // Since the second reading, Brackenfold's member leads; Heathcote was not read at the newest one.
  await page
    .getByRole("navigation", { name: /^(KvK|Event) so far$/ })
    .getByRole("link", { name: "Kills by time" })
    .click();
  const kills = page.getByRole("region", { name: "Server kills by time" });
  await kills
    .getByRole("combobox", { name: "From" })
    .selectOption(`${(times[2] as Date).toISOString().slice(0, 16)}Z`);
  await hydrated(kills.getByRole("button", { name: "Show", exact: true }));
  await kills.getByRole("button", { name: "Show", exact: true }).click();
  await expect(page).toHaveURL(/kills_from=.*&kills_to=end/);
  await expect(kills.getByText(`So far, as of ${at(4)} server time · since`)).toBeVisible();
  const ranked = kills.getByRole("list").filter({ hasText: read.member }).getByRole("listitem");
  await expect(ranked).toHaveCount(1);
  await sees(ranked, read.member);
  await sees(ranked, `+${big(read.kills[4] - read.kills[2])}`);
  await expect(
    kills.getByRole("link", { name: `[${older.tag}] · Members: 1`, exact: true }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");
  await noErrorOrEmpty(page);
  expect(await sideways(page)).toBe(false);
});

/** Where a tap at each fraction of a row's width, halfway down it, lands: the address of the link it opens. */
const tapsAcross = (row: Locator, fractions: number[]) =>
  row.evaluate((li, at) => {
    li.scrollIntoView({ block: "center" });
    const box = li.getBoundingClientRect();
    return at.map(
      (f) =>
        document
          .elementFromPoint(box.left + box.width * f, box.top + box.height / 2)
          ?.closest("a")
          ?.getAttribute("href") ?? null,
    );
  }, fractions);

test("the ledger and alliance pages put a margin column beside the main one on a wide screen, first on a phone (#905)", async ({
  page,
  guards,
}) => {
  const member = (p: Page) =>
    p.locator("main li").filter({ has: p.locator(`a[href="/players/${memberUid("a", 0)}"]`) });
  // Each page: a block of its margin column, then one of its main column.
  const pages: [string, (p: Page) => Locator, (p: Page) => Locator][] = [
    ["/", (p) => p.getByRole("list", { name: "Legend" }), (p) => ledgerRow(p, A)],
    [`/alliances/${A.unionId}`, (p) => p.getByRole("heading", { name: "Growth" }), member],
    [
      `/events/2/alliances/${A.unionId}`,
      (p) => p.getByRole("heading", { name: "Biggest changes in this event" }),
      (p) => p.getByRole("heading", { level: 2, name: "Members", exact: true }),
    ],
  ];
  const wide = (page.viewportSize()?.width ?? 0) >= 1024;
  for (const [path, margin, main] of pages) {
    await leave(guards, () => page.goto(path));
    const [m, n] = await Promise.all([
      margin(page).first().boundingBox(),
      main(page).first().boundingBox(),
    ]);
    if (!m || !n) throw new Error(`${path}: a block is missing`);
    if (wide) {
      expect(m.x, `${path}: the margin column is right of the main one`).toBeGreaterThanOrEqual(
        n.x + n.width,
      );
      // 1200 px less the page's margins, where it was 960.
      expect((await page.locator("main").boundingBox())?.width ?? 0).toBeGreaterThan(1100);
    } else {
      expect(m.y, `${path}: a phone reads the margin first, as before`).toBeLessThan(n.y);
    }
    expect(await sideways(page)).toBe(false);
  }
});

test("a name link in a list opens its page from anywhere on its row (#905)", async ({
  page,
  guards,
}) => {
  const player = (p: Page) => p.locator(`a[href="/players/${memberUid("a", 0)}"]`);
  // The row's start (its rank), its middle (the figures on a wide screen) and its end; Kills by time's alliance
  // tag is a link of its own, in the middle on a phone.
  const across = [0.02, 0.5, 0.97];
  const rows: [string, (p: Page) => Locator, number[]][] = [
    [
      "/alliances",
      (p) => p.locator("main li").filter({ has: p.locator(`a[href^="/alliances/${A.unionId}"]`) }),
      across,
    ],
    [`/alliances/${A.unionId}`, (p) => p.locator("main li").filter({ has: player(p) }), across],
    [
      `/events/2/alliances/${A.unionId}`,
      (p) =>
        p
          .getByRole("region", { name: "Members", exact: true })
          .getByRole("listitem")
          .filter({ has: player(p) }),
      across,
    ],
    [
      "/",
      (p) =>
        p
          .getByRole("region", { name: "Server kills by time" })
          .getByRole("listitem")
          .filter({ has: player(p) }),
      [0.02, 0.75, 0.97],
    ],
  ];
  for (const [path, rowOf, at] of rows) {
    await leave(guards, () => page.goto(path));
    const row = rowOf(page).first();
    const name = await row.getByRole("link").first().getAttribute("href");
    expect(await tapsAcross(row, at), path).toEqual(at.map(() => name));
  }
});

/** Whether `text` sits on one line wherever it shows inside `scope` (a Range over it has one box; a hidden
 * copy has none). */
const onOneLine = (scope: Locator, text: string) =>
  scope.evaluate((root, t) => {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const boxes: number[] = [];
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const at = node.textContent?.indexOf(t) ?? -1;
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + t.length);
      const n = range.getClientRects().length;
      if (n > 0) boxes.push(n);
    }
    if (boxes.length === 0) throw new Error(`"${t}" is not shown`);
    return boxes.every((n) => n === 1);
  }, text);

const eventAlliance = `/events/2/alliances/${A.unionId}`;

test("the event alliance page's totals keep the split's * on its percent's line (#1172)", async ({
  page,
  guards,
}) => {
  await leave(guards, () => page.goto(eventAlliance));
  const band = page.getByRole("region", { name: "Alliance", exact: true });
  const mark = band.locator("details.group\\/split > summary").first();
  const percent = band.getByText(/^\(−\d+\.\d%\)/).first();
  const [m, p] = await Promise.all([mark.boundingBox(), percent.boundingBox()]);
  if (!m || !p) throw new Error("the split mark or its percent is missing");
  expect(Math.abs(m.y + m.height / 2 - (p.y + p.height / 2))).toBeLessThan(12);
});

test("Across events keeps a tracker time and a left count on one line (#1172)", async ({
  page,
  guards,
}) => {
  await leave(guards, () => page.goto(eventAlliance));
  const across = page.locator("#across-events");
  await expect(across).toBeVisible();
  for (const text of ["14:00 server time", `${MINUS}1\u00a0left`]) {
    expect(await onOneLine(across, text), text).toBe(true);
  }
});

test("the bars outside a page, the banner and the cookie bar, take the page's frame width (#1172)", async ({
  page,
  guards,
}) => {
  for (const path of ["/", "/events"]) {
    await leave(guards, () => page.goto(path));
    // Let the page's link prefetches finish before the next visit, or the privacy guard reads them cut off.
    await page.waitForLoadState("networkidle");
    const [frame, bars] = await page.evaluate(() => [
      getComputedStyle(document.querySelector("main") as Element).maxWidth,
      getComputedStyle(document.documentElement).getPropertyValue("--frame-max").trim(),
    ]);
    expect(bars, path).toBe(frame);
  }
});

test("the ledger reads the KvK matchup beside it on a wide screen, under it on a phone (#1172)", async ({
  page,
  guards,
}) => {
  await leave(guards, () => page.goto("/"));
  const box = async (l: Locator) => {
    const b = await l.first().boundingBox();
    if (!b) throw new Error("a block is missing");
    return b;
  };
  const [row, matchup, next, movers] = await Promise.all([
    box(ledgerRow(page, A)),
    box(page.getByRole("heading", { name: "KvK matchup" })),
    box(page.getByText(/^Next update/)),
    box(page.getByRole("heading", { name: "Biggest changes in this event" })),
  ]);
  if ((page.viewportSize()?.width ?? 0) >= 1280) {
    expect(matchup.x, "the matchup is right of the ledger").toBeGreaterThanOrEqual(
      row.x + row.width,
    );
    expect(matchup.y, "and starts beside it, not under it").toBeLessThan(next.y);
  } else {
    expect(matchup.y, "a phone reads it after Next update").toBeGreaterThan(next.y);
    expect(matchup.y, "and before Biggest changes, as before").toBeLessThan(movers.y);
  }
  expect(await sideways(page)).toBe(false);
});

test("Kills by time's card takes the ledger's width (#1172)", async ({ page, guards }) => {
  await leave(guards, () => page.goto("/"));
  const [card, ledger] = await Promise.all([
    page.getByRole("region", { name: "Server kills by time" }).locator(".drawn-card").boundingBox(),
    ledgerRow(page, A).first().boundingBox(),
  ]);
  if (!card || !ledger) throw new Error("a block is missing");
  expect(Math.abs(card.width - ledger.width)).toBeLessThan(8);
});
