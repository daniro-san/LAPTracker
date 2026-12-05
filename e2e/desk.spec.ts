// The Officers' Desk for Lantern Keep's officer (issue 477): Home, Members (a card opens and stays closed once
// closed, #573), a roll call mark that is kept, and Raid prep's "To mark", which counts the Shield mark only
// (#590 F1); the drilldowns are in desk-drilldown.spec.ts. Expected figures are computed from the seed's rows (e2e/fixtures/seed.ts) and written with the
// pages' formatter (`big`); none depends on the day the suite runs, except the dates, which follow it.
import { randomUUID } from "node:crypto";

import type { Locator, Page } from "@playwright/test";

import { toLookOf } from "./fixtures/follow-up-list";
import {
  ALLIANCES,
  CARD_TALKED,
  calendarOf,
  cheeseOf,
  DAILY,
  daysAgo,
  JOINER,
  KVK_ENTRY,
  LEAVER,
  NEEDS_HELP,
  needsHelpDays,
  NOTED,
  lastRosterDay,
  raidOf,
  READ_ONLY,
  guestOf,
  rosterOf,
  seededAt,
  placeOf,
  usDay,
  SHIELD_MARKED,
  WALL_ONLY,
  weekLine,
} from "./fixtures/seed";
import {
  answered,
  big,
  deskFrame,
  expect,
  hydrated,
  isolated,
  labelled,
  openEarlier,
  prepCount,
  sees,
  showMoreUntil,
  signIn,
  test,
} from "./fixtures/test";

const A = ALLIANCES.a;
const desk = `/w/${A.slug}`;
/** Lantern Keep's roster today: the leaver is gone. */
const ROSTER = A.names.length - 1;
/** Each project marks its own member (and its own roll call, cheeseOf). */
const MARKED_BY = { phone: A.names[6], wide: A.names[7], iphone: A.names[8] } as Record<
  string,
  string
>;
const cal = calendarOf(seededAt());

test.beforeEach(async ({ context }) => {
  await signIn(context, "a", "officer");
});

/** Issue 1150: on a phone the Members list starts on the first screen: its search field is above the tabs. */
async function searchOnFirstScreen(page: Page) {
  const [search, tabs] = await Promise.all([
    page.getByRole("searchbox").boundingBox(),
    page.getByRole("navigation", { name: "Sections" }).boundingBox(),
  ]);
  expect((search?.y ?? 1e4) + (search?.height ?? 0)).toBeLessThanOrEqual(tabs?.y ?? 0);
}

/** Issue 1150: at the very end of the page the open pane keeps its place, 8 px from the top, over the frame's
 * Feedback footer, instead of being pushed up past its title. */
async function paneKeptAtEnd(page: Page, name: string) {
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const pane = page.getByRole("complementary", { name });
  await expect.poll(async () => Math.round((await pane.boundingBox())?.y ?? -1)).toBe(8);
}

/** A tap on `target` that saves (POST /api/w/<slug>/roll-call), waited for before the page is left. */
async function tapAndSave(page: Page, target: import("@playwright/test").Locator) {
  const saved = page.waitForResponse((r) => r.url().endsWith(`/api/w/${A.slug}/roll-call`));
  await hydrated(target);
  await target.click();
  await (await saved).finished();
}

test("Home shows the alliance, its activity and its week line", async ({ page }, info) => {
  await page.goto(desk);
  await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
  await deskFrame(page, A);
  // Recent activity: the seed's "All fine" on this project's card member, by its officer; the tests' own
  // writes are newer, so it may be on a later page.
  const activity = page.getByRole("region", { name: "Recent activity" }).first();
  const fine = A.names[CARD_TALKED[info.project.name] as number] as string;
  const noted = activity.getByRole("listitem").filter({
    hasText: new RegExp(`^${isolated("Officer LNK")} noted ${isolated(fine)} is fine`),
  });
  await showMoreUntil(activity, noted);
  await expect(noted).toHaveCount(1);
  // D146: every member at the coin cap yesterday, the median quest points, the week's donations.
  const w = weekLine(seededAt());
  const week = page.getByRole("region", { name: "Members this week" }).first();
  await sees(
    week,
    `Alliance Help: ${w.members} of ${w.members} reached 1,000 yesterday · daily quest points yesterday, median ${DAILY.active} · donations ${w.week} ${big(w.donations)}`,
  );
  await expect(week.getByRole("heading", { name: "Top donors" })).toBeVisible();
  // Issue 465: the seed puts everyone at the cap every day, so the same name is also in "Helped the alliance
  // every day" once the week has 5 days of reads (`w.steady`: from Saturday to Monday); the first row is the
  // donors one.
  const named = week.getByRole("listitem").filter({ hasText: A.names[0] as string });
  await expect(named.first()).toBeVisible();
  // #975: the seed thanks 10 people, 12 or fewer, so their lines stay open with no fold (the fold over 12 is
  // HomeMembers.test.ts's).
  await expect(week.getByText(/^People in this week’s thanks · \d+$/)).toHaveCount(0);
  const steady = named.filter({ hasText: "Helped the alliance every day" });
  if (w.steady) await expect(steady).toBeVisible();
  else await expect(steady).toHaveCount(0);
  // Issue 585: Follow-up's numbers, linked to Follow-up, in a card of Home's main column before "Today and
  // tomorrow" (slice 4), and no longer in "Members this week". The seed gives everyone quest points and coins
  // at the cap (DAILY) and records no facts for its new members, so the list holds `toLookOf`
  // (e2e/fixtures/follow-up-list.ts). The noted ones are CARD_TALKED's, whatever the card test below holds;
  // they are a link of their own (desk-drilldown.spec.ts).
  const card = page.getByRole("region", { name: "Follow-up" });
  const n = toLookOf();
  const followUp = card.getByRole("link", {
    name: new RegExp(`^${n} members? to look at this week$`),
  });
  await expect(followUp).toHaveAttribute("href", `/w/${A.slug}/follow-up`);
  await expect(
    card.getByRole("link", { name: `${NOTED} already noted by officers`, exact: true }),
  ).toBeVisible();
  const next = page.getByRole("region", { name: "Today and tomorrow" });
  const [cardBox, nextBox] = [await card.boundingBox(), await next.boundingBox()];
  expect(cardBox && nextBox && cardBox.y < nextBox.y).toBe(true);
  await expect(week.getByRole("link", { name: /to look at/ })).toHaveCount(0);
  // With someone to look at, "Everyone looks fine" never shows; on Sunday and Monday (server days), while
  // the week is not thanked yet (the seed shares none), the thanks nudge shows too (D114).
  await expect(page.getByText("Everyone looks fine this week.")).toHaveCount(0);
  // "Send screenshots" is a card of its own, out of "To review", which holds nothing in the seed, so no
  // "waiting in To review" jump either (slice 4).
  const review = page.getByRole("region", { name: "To review" });
  await sees(review, "Nothing to review.");
  await expect(review.getByRole("button", { name: "Send screenshots" })).toHaveCount(0);
  await expect(
    page
      .getByRole("region", { name: "Screenshots" })
      .getByRole("button", { name: "Send screenshots" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /waiting in “To review”/ })).toHaveCount(0);
  // The day the suite runs on (the real one, or E2E_DATE's: e2e/clock.ts) picks the branch; thanks.test.ts
  // covers the weekdays.
  if ([0, 1].includes(new Date(cal.today).getUTCDay())) {
    await sees(week, "Time for the weekly appreciation post");
  } else {
    await expect(page.getByText("Time for the weekly appreciation post")).toHaveCount(0);
  }

  // The line leads to Follow-up, which lists the marked member first, under "Needs help", with since when,
  // who added the mark and why, and last week's Talked as context (slice 2); the hint names the way out (S3).
  await hydrated(followUp);
  await followUp.click();
  await expect(page.getByRole("heading", { level: 1, name: "Follow-up" })).toBeVisible();
  await deskFrame(page, A);
  const name = A.names[NEEDS_HELP.k] as string;
  const helpGroup = page.getByRole("region", { name: "Needs help · 1" });
  await sees(
    helpGroup,
    "They stay here each week until someone taps their name, then “No longer needs help”.",
  );
  const row = helpGroup
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: labelled("", name) }) });
  const days = needsHelpDays(seededAt());
  const officer = "\\u2068?Officer LNK\\u2069?";
  await expect(row).toContainText(new RegExp(`Since ${usDay(days.marked)} · added by ${officer}`));
  await sees(row, `“${NEEDS_HELP.note}”`);
  await expect(row).toContainText(
    new RegExp(`Recorded last week: ${officer} · ${usDay(days.talked)}: Talked to them`),
  );
  await sees(row, `“${NEEDS_HELP.said}”`);
  await expect(page.getByRole("region", { name: /^Worth a hello/ })).toHaveCount(0);
});

test("Members: a card opens from the list and stays closed once closed, after a reload too", async ({
  page,
}, info) => {
  // A clock the test moves on: "a moment after closing" (#573) is then 1.5 s of the page's own time.
  await page.clock.install();
  await page.goto(`${desk}/members`);
  await expect(page.getByRole("heading", { level: 1, name: "Members" })).toBeVisible();
  await deskFrame(page, A);
  await sees(page.locator("main"), `${ROSTER} of ${ROSTER} members`);
  // Issue 585 S3: the first group (it holds the member marked Needs help) says its status words, no count,
  // and points at Follow-up for the week's list while that tab is on.
  const first = page.getByRole("region", { name: "Check in or Needs help" });
  await sees(first, "This week’s list: Follow-up ›");
  await expect(first.getByRole("link", { name: "Follow-up ›" })).toHaveAttribute(
    "href",
    `/w/${A.slug}/follow-up`,
  );
  // Each project's own member (CARD_TALKED): the Talked below is theirs alone.
  const k = CARD_TALKED[info.project.name] as number;
  const name = A.names[k] as string;
  // A member's line: a card in a list below 1024 px, a table row from 1024 px (D122); its name opens the card.
  const lineOf = (n: string) =>
    page
      .getByRole("listitem")
      .or(page.getByRole("row"))
      .filter({ has: page.getByRole("button", { name: labelled("R\\d ", n) }) });
  const row = page.getByRole("button", { name: labelled("R\\d ", name) }).first();
  const now = rosterOf("a", k);
  await sees(lineOf(name), `R2 ${name}`);
  await sees(lineOf(name), big(now.might));
  // The joiner is marked new since the last event; the leaver is not on the list.
  await sees(
    lineOf(A.names[JOINER] as string),
    `New · first seen ${usDay(cal.events[1] as string)}`,
  );
  await expect(
    page.getByRole("button", { name: labelled("R\\d ", A.names[LEAVER] as string) }),
  ).toHaveCount(0);

  if (info.project.name === "phone") await searchOnFirstScreen(page);
  await hydrated(row);
  await row.click();
  // Below 1024 px the card is a sheet (a dialog); from 1024 px a pane beside the list (D122).
  const card =
    (page.viewportSize()?.width ?? 0) < 1024
      ? page.getByRole("dialog", { name })
      : page.locator("main");
  await expect(card.getByRole("heading", { name, level: 2 })).toBeVisible();
  // Issue 909: from 1024 px the thanks line is beside the list, the open member's pane is the window's height
  // less 8 px above and 32 px below, and a row of the table is at least 44 px tall.
  const wide = page.viewportSize();
  if (wide && wide.width >= 1024) {
    // A missing box reads as 0 × 0 at the origin, which fails every check below.
    const at = async (l: Locator) => (await l.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
    const [pane, line, thanks] = await Promise.all([
      at(page.getByRole("complementary", { name })),
      at(row),
      at(page.getByRole("region", { name: /^Top this week · / })),
    ]);
    expect(Math.round(pane.height)).toBe(wide.height - 40);
    expect(line.height).toBeGreaterThanOrEqual(44);
    expect(thanks.x).toBeGreaterThan(line.x + line.width);
    await paneKeptAtEnd(page, name);
  }
  await sees(card, `Might ${big(now.might)}`);
  await sees(card, `Kills ${big(now.kills)}`);
  // Overview: the last 7 days' averages and the might change over them.
  await expect(card.getByRole("tab", { name: "Overview", selected: true })).toBeVisible();
  await expect(card.getByRole("heading", { name: "Last 7 days" })).toBeVisible();
  await sees(card, `Daily quest points Average ${DAILY.active} · 7 days`);
  await sees(card, `Donations Average ${big(DAILY.tech)} · 7 days`);
  // Each bar says its day and value in sr-only text inside its list item (D158), not an aria-label.
  await expect(
    card.getByRole("listitem").filter({ hasText: `${usDay(lastRosterDay())}: ${DAILY.active}` }),
  ).toBeVisible();
  // What the bars are drawn against: coins and quest points their daily caps, donations the alliance's best
  // member-day (D158, #739).
  await sees(card, "Bars: coins out of 1,000 and quest points out of");
  await sees(card, `donations against ${big(DAILY.tech)}, the alliance's best day`);
  const change = rosterOf("a", k).might - rosterOf("a", k, 7).might;
  await sees(card, `Might +${big(change)} since ${usDay(daysAgo(7))}`);
  // Issue 516: "Talked to them" on the card records it; the card is read again and its week line names it
  // instead of the seed's "All fine". The card's Undo puts the "All fine" back at once.
  const today = usDay(daysAgo(0));
  const fine = new RegExp(`^This week: All fine, ${today} · ${isolated("Officer LNK")}$`);
  const week = new RegExp(`^This week: Talked ${today} · ${isolated("Officer LNK")}$`);
  const talked = card.getByRole("button", { name: "Talked to them" });
  await expect(card.getByText(fine)).toBeVisible();
  await talked.click();
  await expect(card.getByRole("status").filter({ hasText: /^Saved\./ })).toBeVisible();
  await expect(talked).toBeDisabled();
  await expect(card.getByText(week)).toBeVisible();
  await card.getByRole("button", { name: "Undo" }).click();
  await expect(card.getByRole("status").filter({ hasText: /^Undone\.$/ })).toBeVisible();
  await expect(card.getByText(fine)).toBeVisible();
  await expect(card.getByText(week)).toHaveCount(0);
  await expect(talked).toBeEnabled();
  // Tapped again, the Talked is kept after a reload (below), then undone there.
  const path = `/api/w/${A.slug}/follow-up`;
  const sent = page.waitForRequest((r) => r.url().endsWith(path) && r.method() === "POST");
  await talked.click();
  await expect(card.getByRole("status").filter({ hasText: /^Saved\./ })).toBeVisible();
  await expect(card.getByText(week)).toBeVisible();
  const { uid, requestId } = (await sent).postDataJSON() as { uid: number; requestId: string };
  // "Message to send" opens Follow-up's ready message with its two copies (D140).
  const message = card.getByRole("button", { name: "Message to send" });
  await message.click();
  await expect(message).toHaveAttribute("aria-expanded", "true");
  await expect(card.getByRole("heading", { name: "A message you can send" })).toBeVisible();
  // No language recorded or read for the seeded member: the officer's, English, pressed.
  await expect(card.getByRole("button", { name: "English" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(card.getByRole("button", { name: "Copy for game mail" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Copy for Discord" })).toBeVisible();
  await message.click();
  await expect(message).toHaveAttribute("aria-expanded", "false");
  await expect(card.getByRole("heading", { name: "A message you can send" })).toBeHidden();
  // Info: the map position stays hidden until "Show map position" is tapped (D71: the own alliance only).
  const place = placeOf("a", k);
  const map = `X ${place.x} · Y ${place.y}`;
  await card.getByRole("tab", { name: "Info" }).click();
  await expect(card.getByText(map)).toHaveCount(0);
  await card.getByRole("button", { name: "Show map position" }).click();
  await expect(card.getByText(map)).toBeVisible();
  await expect(page).toHaveURL(/[?&]m=\d+/);

  await card.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("heading", { name, level: 2 })).toBeHidden();
  // #573: the card used to open again a moment after closing, with "Loading…".
  await page.clock.runFor(1500);
  await expect(page.getByRole("heading", { name, level: 2 })).toBeHidden();
  await expect(page.getByText("Loading…")).toBeHidden();
  await expect(page).not.toHaveURL(/[?&]m=/);
  await expect(row).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Members" })).toBeVisible();
  await sees(page.locator("main"), `${ROSTER} of ${ROSTER} members`);
  await expect(page.getByRole("heading", { name, level: 2 })).toBeHidden();
  // The Talked is kept: the card opened again after the reload names it (it opens on the last tab picked,
  // Info, D136).
  const reopen = async () => {
    await hydrated(row);
    await row.click();
    await card.getByRole("tab", { name: "Overview" }).click();
  };
  await reopen();
  await expect(card.getByText(week)).toBeVisible();
  // Put back: the card offers Undo only until it is read again from a new page, so this is the Undo it
  // sends, for the record the tap made; after a reload the card names the seed's "All fine" again.
  const undo = await page.request.post(path, {
    // The page's own origin: the iphone project's is https, not BASE_URL's.
    headers: { origin: new URL(page.url()).origin },
    data: { uid, action: "undo", target: requestId, requestId: randomUUID() },
  });
  expect(undo.status()).toBe(200);
  await card.getByRole("button", { name: "Close" }).click();
  await expect(page).not.toHaveURL(/[?&]m=/);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Members" })).toBeVisible();
  await reopen();
  await expect(card.getByText(fine)).toBeVisible();
  await expect(card.getByText(week)).toHaveCount(0);
});

test("a read-only seat sees the desk with no control that writes, copies or exports, and is refused a write (D181)", async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== "phone", "nothing here depends on the window");
  // A map plan an officer made: its page has the shared Delete (D123), which carries `data-write` (#427).
  await signIn(context, "a", "officer");
  await page.goto(desk);
  const made = await page.request.post(`/api/w/${A.slug}/map-plans`, {
    headers: { origin: new URL(page.url()).origin },
    data: {
      action: "create",
      requestId: randomUUID(),
      kind: "kvk",
      name: "Seat check",
      from: "empty",
    },
  });
  const plan = ((await made.json()) as { id: number }).id;
  await signIn(context, "a", "officer", undefined, READ_ONLY.token);
  for (const path of ["", "/members", "/calendar", "/notices", "/roll-call", "/insights"]) {
    await page.goto(`${desk}${path}`);
    await expect(page.getByText("Read-only access.")).toBeVisible();
    await expect(page.locator("[data-write]:visible"), path).toHaveCount(0);
  }
  // The controls are on the page and hidden, not missing: Notices' "Write a notice" is one.
  await page.goto(`${desk}/notices`);
  await expect(page.locator("a[data-write]", { hasText: "Write a notice" })).toBeHidden();
  await expect(page.locator("a[data-write]", { hasText: "Write a notice" })).toHaveCount(1);
  await page.goto(`${desk}/plans/${plan}`);
  await expect(page.getByText("Read-only access.")).toBeVisible();
  await expect(page.locator("[data-write]:visible")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete plan", includeHidden: true })).toBeHidden();
  // A write the page would send is refused at the door, so Home's activity has no line by the seat.
  const sent = await page.request.post(`/api/w/${A.slug}/calendar`, {
    headers: { origin: new URL(page.url()).origin },
    data: { action: "delete", entry: 1, scope: "all", week: "2026-11-16", requestId: randomUUID() },
  });
  expect([sent.status(), await sent.json()]).toEqual([403, { code: "read_only" }]);
  await page.goto(desk);
  const activity = page.getByRole("region", { name: "Recent activity" }).first();
  await expect(activity).toBeVisible();
  await expect(activity.getByText(READ_ONLY.name)).toHaveCount(0);
  // Alliance settings: who can open the desk, the seat marked read-only (owner, 2026-11-29).
  await page.goto(`${desk}/settings`);
  const access = page.getByRole("region", { name: "Who can open the desk" });
  await expect(access.getByRole("listitem").filter({ hasText: READ_ONLY.name })).toContainText(
    "Read-only",
  );
});

test("the R5 removes a person's access from Who can open the desk, asked first, and takes it back with Undo (issue 621)", async ({
  page,
  context,
  guards,
}, info) => {
  test.skip(info.project.name !== "phone", "one database row: one project changes it");
  const api = `/api/w/${A.slug}/desk-access`;
  const GUEST = guestOf(info.repeatEachIndex);
  // Lantern Keep's officer is linked to its R5 in the seed.
  await signIn(context, "a", "officer");
  await page.goto(`${desk}/settings`);
  const access = page.getByRole("region", { name: "Who can open the desk" });
  const guest = access.getByRole("listitem").filter({ hasText: GUEST.name });
  const remove = guest.getByRole("button", { name: labelled("Remove access: ", GUEST.name) });
  await hydrated(remove);
  // No Remove on the R5's own entry.
  const own = access.getByRole("listitem").filter({ hasText: "Officer LNK" });
  await expect(own.getByRole("button")).toHaveCount(0);
  await remove.click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText(labelled("Remove ", GUEST.name));
  await expect(ask.getByRole("button", { name: "Keep access" })).toBeFocused();
  await answered(page, guards, api, () =>
    ask.getByRole("button", { name: "Remove access" }).click(),
  );
  await expect(access.getByRole("status")).toContainText(labelled("", GUEST.name));
  await expect(guest).toHaveCount(0);
  const undo = access.getByRole("button", { name: "Undo" });
  await answered(page, guards, api, () => undo.click());
  await expect(guest).toBeVisible();
});

test("Roll call: a mark shows at once, is kept after a reload and in the list, then clears", async ({
  page,
}, info) => {
  const name = MARKED_BY[info.project.name] as string;
  const cheese = cheeseOf(info.project.name, info.repeatEachIndex);
  const title = `Cheese Trap · Lv.${cheese.level}`;
  // The card's counts, one per line at most ("Not set" and the counts above zero are chips since 2026-11-22).
  const summary = (marked: number) =>
    `${marked} of ${ROSTER} marked Took part ${marked} Not this time 0 Not set ${ROSTER - marked}`;
  // The roll call by its own title: the list's order follows the weekday.
  const listed = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  const main = page.locator("main");
  const tile = page.getByRole("listitem").filter({ hasText: name });
  const tookPart = tile.getByRole("button", { name: labelled("Took part: ", name) });
  const openAll = async () => {
    const all = page.getByRole("button", { name: `All ${ROSTER}` });
    await hydrated(all);
    await all.click();
  };

  await page.goto(`${desk}/roll-call`);
  await openEarlier(page);
  await expect(page.getByRole("heading", { level: 1, name: "Roll call" })).toBeVisible();
  await deskFrame(page, A);
  await sees(listed, summary(0));
  await listed.getByRole("link", { name: "Mark ›" }).click();

  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await sees(main, `0 of ${ROSTER} marked`);
  await expect(page.getByRole("button", { name: `To mark ${ROSTER}` })).toBeVisible();
  await sees(tile, "Not set");
  await tapAndSave(page, tookPart);
  // At once: the tile says so, and the counts move (the tile stays where it is until a chip is tapped).
  await sees(tile, "Took part");
  await sees(main, `1 of ${ROSTER} marked`);
  await expect(page.getByRole("button", { name: "Took part: 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: `To mark ${ROSTER - 1}` })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await sees(main, `1 of ${ROSTER} marked`);
  await expect(page.getByRole("button", { name: `To mark ${ROSTER - 1}` })).toBeVisible();
  await openAll();
  await sees(tile, "Took part");
  await page.goto(`${desk}/roll-call`);
  await openEarlier(page);
  await sees(listed, summary(1));

  // A second tap clears it again, on screen, after a reload and in the list.
  await listed.getByRole("link", { name: "Mark ›" }).click();
  await openAll();
  await tapAndSave(page, tookPart);
  await sees(tile, "Not set");
  await sees(main, `0 of ${ROSTER} marked`);
  await page.reload();
  await sees(main, `0 of ${ROSTER} marked`);
  await expect(page.getByRole("button", { name: `To mark ${ROSTER}` })).toBeVisible();
  await page.goto(`${desk}/roll-call`);
  await openEarlier(page);
  await sees(listed, summary(0));
});

/** Raid prep of `week`, with its seeded marks: 4 Shield marks, 2 members with a wall mark only. */
async function seededRaidPrep(page: Page, week: string) {
  await page.goto(`${desk}/roll-call/mark?entry=${KVK_ENTRY}&week=${week}`);
  await expect(page.getByRole("heading", { level: 1, name: "Raid prep" })).toBeVisible();
  await deskFrame(page, A);
}

test("Raid prep: To mark counts the members with no Shield mark", async ({ page }) => {
  await seededRaidPrep(page, cal.raid.week);
  // Two members have a squads-off-the-wall mark and no Shield mark: they are still to mark (#590 F1).
  const toMark = ROSTER - SHIELD_MARKED.length;
  await expect(page.getByRole("button", { name: `To mark ${toMark}` })).toBeVisible();
  await expect(page.getByRole("button", { name: `All ${ROSTER}` })).toBeVisible();
  // One of the seeded Shield marks is ✗ (the linked member's).
  const marked = SHIELD_MARKED.length;
  await sees(page.locator("main"), prepCount(ROSTER - marked, 1, marked - 1));
  // Under "To mark": the two wall-only members, with no Shield mark yet; the four marked are folded away.
  for (const k of WALL_ONLY) {
    const name = A.names[k] as string;
    const tile = page.getByRole("listitem").filter({ hasText: name }).first();
    await sees(tile, "Not set");
    await expect(
      tile.getByRole("button", { name: labelled("Off the wall: ", name) }),
    ).toHaveAttribute("aria-pressed", "true");
  }
  for (const k of SHIELD_MARKED) {
    await expect(page.getByRole("listitem").filter({ hasText: A.names[k] as string })).toHaveCount(
      0,
    );
  }
  await expect(
    page.getByRole("button", { name: `Marked (${SHIELD_MARKED.length})` }),
  ).toBeVisible();
});

test("Raid prep: a Shield mark moves To mark at once and is kept after a reload", async ({
  page,
}, info) => {
  // Phone only, on a later week of its own per repeat (raidOf): the counts are that roll call's alone.
  test.skip(info.project.name !== "phone", "one project marks Raid prep");
  const { week } = raidOf(seededAt(), info.repeatEachIndex);
  const name = A.names[WALL_ONLY[0] as number] as string;
  const marked = SHIELD_MARKED.length;
  const shieldUp = page.getByRole("button", { name: labelled("Shield up: ", name) });
  const main = page.locator("main");
  await seededRaidPrep(page, week);
  await expect(page.getByRole("button", { name: `To mark ${ROSTER - marked}` })).toBeVisible();
  await tapAndSave(page, shieldUp);
  await expect(page.getByRole("button", { name: `To mark ${ROSTER - marked - 1}` })).toBeVisible();
  await sees(main, prepCount(ROSTER - marked - 1, 1, marked));
  await page.reload();
  await expect(page.getByRole("button", { name: `To mark ${ROSTER - marked - 1}` })).toBeVisible();
  await sees(main, prepCount(ROSTER - marked - 1, 1, marked));
  // Tapped again, the mark clears, and stays cleared after a reload.
  const all = page.getByRole("button", { name: `All ${ROSTER}` });
  await hydrated(all);
  await all.click();
  await tapAndSave(page, shieldUp);
  await sees(main, prepCount(ROSTER - marked, 1, marked - 1));
  await page.reload();
  await expect(page.getByRole("button", { name: `To mark ${ROSTER - marked}` })).toBeVisible();
  await sees(main, prepCount(ROSTER - marked, 1, marked - 1));
});
