// The sheet frame's history entry (issue 1214, sheet-close.ts), pinned before any change to it: Back closes
// the open sheet and stays on the page, Forward never opens a closed sheet again, Close and Escape leave no
// entry behind, a sheet opened from a link, two sheets one after the other, and the "Discard your changes?"
// step on a member's own form (issue 914). After each, one Back leaves for the page before: no step is left
// over. Two sheets open with a refresh under them: Back then Forward closes only the top one (issue 1221).
// The account sheet over a second sheet is in desk-account.spec.ts.
import type { Page } from "@playwright/test";

import { ALLIANCES, uidOf } from "./fixtures/seed";
import {
  answered,
  expect,
  leave,
  openAccount,
  savedAndRefreshed,
  signIn,
  test,
} from "./fixtures/test";

const A = ALLIANCES.a;
const desk = `/w/${A.slug}`;
const members = `${desk}/members`;
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
/** The open sheets on the current history entry; 0 once the page's own entry is back. */
const depth = (page: Page) => page.evaluate(() => (history.state?.lapSheet as number) ?? 0);

test.beforeEach(async ({ context }) => {
  await signIn(context, "a", "officer");
});

for (const way of ["Back", "Close", "Escape"] as const) {
  test(`${way} closes the sheet on the same page, Forward does not open it again, and one Back then leaves`, async ({
    page,
    guards,
  }) => {
    await page.goto(desk);
    await leave(guards, () => page.goto(members));
    const sheet = await openAccount(page);
    if (way === "Back") await page.goBack();
    else if (way === "Close") await sheet.getByRole("button", { name: "Close" }).click();
    else await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(members);
    await expect(heading(page, "Members")).toBeVisible();
    await expect.poll(() => depth(page)).toBe(0);

    // Forward lands on the closed sheet's entry, which steps back off it at once.
    await page.evaluate(() => history.forward());
    await expect.poll(() => depth(page)).toBe(0);
    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(members);

    await leave(guards, () => page.goBack());
    await expect(heading(page, "Home")).toBeVisible();
  });
}

test("two sheets one after the other: Back closes only the second, and one more Back leaves", async ({
  page,
  guards,
}) => {
  await page.goto(desk);
  await leave(guards, () => page.goto(members));
  const account = await openAccount(page);
  await page.keyboard.press("Escape");
  await expect(account).toBeHidden();
  // "Send feedback" at the foot of the page; "Feedback" in the wide frame.
  await page.getByRole("button", { name: /^(Send feedback|Feedback)$/ }).click();
  const feedback = page.getByRole("dialog", { name: "Send feedback" });
  await expect(feedback).toBeVisible();
  await page.goBack();
  await expect(feedback).toBeHidden();
  await expect(account).toBeHidden();
  await expect(heading(page, "Members")).toBeVisible();
  await leave(guards, () => page.goBack());
  await expect(heading(page, "Home")).toBeVisible();
});

test("two sheets open and a refresh under them: Back closes the top one, Forward closes nothing, and each Back does one step", async ({
  page,
  guards,
}) => {
  await page.goto(desk);
  await leave(guards, () => page.goto(members));
  const account = await openAccount(page);
  const opener = account.getByRole("button", { name: /^Your settings/ });
  await answered(page, guards, `/api${desk}/profile`, () => opener.click());
  const settings = page.getByRole("dialog", { name: "Your settings" });
  await expect(settings).toBeVisible();
  // Saving the name as it is refreshes the page (router.refresh()) while both sheets are open.
  await savedAndRefreshed(page, members, () =>
    settings.getByRole("button", { name: "Save" }).click(),
  );
  await expect(settings.getByText("Saved.")).toBeVisible();
  await guards.readAll();

  await page.goBack();
  await expect(settings).toBeHidden();
  await expect(account).toBeVisible();
  await page.evaluate(() => history.forward());
  // Wait past the forward step: a wrong close would have happened by then.
  await expect.poll(() => depth(page)).toBe(1);
  await expect(account).toBeVisible();
  await expect(settings).toBeHidden();

  await page.goBack();
  await expect(account).toBeHidden();
  await expect(heading(page, "Members")).toBeVisible();
  await leave(guards, () => page.goBack());
  await expect(heading(page, "Home")).toBeVisible();
});

test("a sheet over a page opened from a link: Back closes the sheet and keeps the member, then leaves", async ({
  page,
  guards,
}) => {
  const k = 0;
  const name = A.names[k] as string;
  const uid = uidOf("a", k);
  await page.goto(desk);
  // Below 1024 px the link opens the member's card as a sheet; from 1024 px as the pane beside the list
  // (D122), whose Edit info is the sheet.
  const phone = (page.viewportSize()?.width ?? 0) < 1024;
  const card = phone
    ? page.getByRole("dialog", { name })
    : page.getByRole("complementary", { name });
  await answered(page, guards, `/api${members}/${uid}`, () => page.goto(`${members}?m=${uid}`));
  await expect(card.getByRole("heading", { name, level: 2 })).toBeVisible();
  let sheet = card;
  if (!phone) {
    await card.getByRole("tab", { name: "Info" }).click();
    await card.getByRole("button", { name: "Edit info" }).click();
    sheet = page.getByRole("dialog", { name: /^Info: / });
    await expect(sheet).toBeVisible();
  }
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(heading(page, "Members")).toBeVisible();
  // The phone's card had the link's address on its own entry; the pane keeps it.
  await expect(page).toHaveURL(phone ? members : `${members}?m=${uid}`);
  if (!phone) await expect(card.getByRole("heading", { name, level: 2 })).toBeVisible();
  await page.evaluate(() => history.forward());
  await expect.poll(() => depth(page)).toBe(0);
  await expect(sheet).toBeHidden();
  await leave(guards, () => page.goBack());
  await expect(heading(page, "Home")).toBeVisible();
});

test("a member's form with unsaved changes asks before Back or Escape closes it, and Discard leaves no step behind", async ({
  page,
  context,
  guards,
}) => {
  await signIn(context, "a", "member");
  await page.goto(`${desk}/board`);
  await leave(guards, () => page.goto(`${desk}/board/me`));
  await expect(heading(page, "Your page")).toBeVisible();
  const row = page.getByRole("button", { name: /^Days you are away/ });
  await row.click();
  const sheet = page.getByRole("dialog", { name: "Days you are away" });
  await expect(sheet).toBeVisible();
  const until = sheet.getByLabel("Last day away");
  await until.fill("2030-01-15");
  const ask = sheet.getByRole("alert").filter({ hasText: "Discard your changes?" });

  // Back asks and keeps the sheet; so does a second Back: the page is not left.
  for (let i = 0; i < 2; i += 1) {
    await page.goBack();
    await expect(ask).toBeVisible();
    await expect(sheet).toBeVisible();
    await expect(heading(page, "Your page")).toBeVisible();
  }
  await sheet.getByRole("button", { name: "Keep editing" }).click();
  await expect(ask).toBeHidden();
  await expect(until).toHaveValue("2030-01-15");

  await page.keyboard.press("Escape");
  await expect(ask).toBeVisible();
  await sheet.getByRole("button", { name: "Discard" }).click();
  await expect(sheet).toBeHidden();
  await expect.poll(() => depth(page)).toBe(0);
  await expect(heading(page, "Your page")).toBeVisible();
  await leave(guards, () => page.goBack());
  await expect(heading(page, "Next 7 days in the alliance")).toBeVisible();
});
