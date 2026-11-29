// The header's account sheet (issue 907): the focus, the language and the theme, a second sheet over it, the
// way back from Alliance settings, Sign out with unsaved text, and an officer's preview of the board. It
// changes nothing on the server, so it also runs on WebKit (the `iphone` project), where a tapped button does
// not take the focus and a checked radio ignores Space.
import type { Locator, Page, TestInfo } from "@playwright/test";

import { ALLIANCES } from "./fixtures/seed";
import {
  accountButton,
  deskFrame,
  expect,
  type Guards,
  hydrated,
  openAccount,
  savedAndRefreshed,
  sees,
  signIn,
  test,
} from "./fixtures/test";

const A = ALLIANCES.a;
const desk = `/w/${A.slug}`;
const members = `${desk}/members`;
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });

test.beforeEach(async ({ context }) => {
  await signIn(context, "a", "officer");
});

/** Tap, as the project's device does it. */
const press = (target: Locator, info: TestInfo) =>
  info.project.use.hasTouch ? target.tap() : target.click();

/**
 * Runs `action`, then waits for the answer from `path` and until the guards have read it: once the page is
 * left, an answer still being read cannot be, even one that had arrived in whole.
 */
async function answered(page: Page, guards: Guards, path: string, action: () => Promise<unknown>) {
  const answer = page.waitForResponse((r) => new URL(r.url()).pathname === path);
  await action();
  await answer;
  await guards.readAll();
}

/** Chooses French in the open account sheet; returns the sheet once the page is in French. */
async function toFrench(page: Page, path: string): Promise<Locator> {
  await savedAndRefreshed(page, path, () => page.getByRole("radio", { name: "Français" }).check());
  const sheet = page.getByRole("dialog", { name: "Compte" });
  await expect(sheet.getByRole("radio", { name: "Français" })).toBeChecked();
  return sheet;
}

test("the header is one row, and its account sheet takes the focus, gives it back and keeps the language", async ({
  page,
  guards,
}, info) => {
  await page.goto(members);
  await deskFrame(page, A);
  const header = await page.getByRole("banner").boundingBox();
  expect(header?.height).toBeLessThanOrEqual(64);

  const button = accountButton(page);
  await hydrated(button);
  const sheet = page.getByRole("dialog", { name: "Account" });
  for (const close of [
    () => page.keyboard.press("Escape"),
    () => press(sheet.getByRole("button", { name: "Close" }), info),
  ]) {
    await press(button, info);
    await expect(sheet.getByRole("heading", { name: "Account" })).toBeFocused();
    await close();
    await expect(sheet).toBeHidden();
    await expect(button).toBeFocused();
  }

  await openAccount(page);
  await expect(sheet.getByText(`${A.tag} · ${A.name}`)).toBeVisible();
  await expect(sheet.getByRole("radio", { name: "English" })).toBeChecked();
  const french = await toFrench(page, members);
  await french.getByRole("button", { name: "Fermer" }).click();
  await expect(heading(page, "Membres")).toBeVisible();
  await guards.readAll();
  await page.reload();
  await expect(heading(page, "Membres")).toBeVisible();
});

for (const way of ["Close", "Escape", "Back"] as const) {
  test(`after a language change, ${way} on Your settings leaves the account sheet open, and each Back does one step`, async ({
    page,
    guards,
  }) => {
    await page.goto(desk);
    await guards.readAll();
    await page.goto(members);
    await openAccount(page);
    const account = await toFrench(page, members);
    const opener = account.getByRole("button", { name: /^Vos réglages/ });
    await answered(page, guards, `/api${desk}/profile`, () => opener.click());
    const settings = page.getByRole("dialog", { name: "Vos réglages" });
    await expect(settings).toBeVisible();
    if (way === "Close") await settings.getByRole("button", { name: "Fermer" }).click();
    else if (way === "Escape") await page.keyboard.press("Escape");
    else await page.evaluate(() => history.back());
    await expect(settings).toBeHidden();
    // The step off the closed sheet's history entry has landed, so a wrong close would have happened.
    await expect.poll(() => page.evaluate(() => history.state?.lapSheet)).toBe(1);
    await expect(account).toBeVisible();
    await expect(opener).toBeFocused();

    await page.evaluate(() => history.back());
    await expect(account).toBeHidden();
    await expect(heading(page, "Membres")).toBeVisible();
    await guards.readAll();
    await page.goBack();
    await expect(heading(page, "Accueil")).toBeVisible();
  });
}

test("Sign out asks first while a notice is not saved, and Stay signed in keeps the account sheet and the text, after a language change too", async ({
  page,
}) => {
  const path = `${desk}/notices/new`;
  await page.goto(path);
  await expect(heading(page, "New notice")).toBeVisible();
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  await hydrated(title);
  await title.fill("Gate drill at dusk");
  for (const french of [false, true]) {
    let sheet = await openAccount(page);
    if (french) sheet = await toFrench(page, path);
    const words = french
      ? { out: "Se déconnecter", ask: /^Se déconnecter/, stay: "Rester connecté" }
      : { out: "Sign out", ask: /^Sign out\?/, stay: "Stay signed in" };
    await sheet.getByRole("button", { name: words.out }).click();
    const ask = page.getByRole("alertdialog", { name: words.ask });
    await expect(ask.getByRole("button", { name: words.stay })).toBeFocused();
    await ask.getByRole("button", { name: words.stay }).click();
    await expect(ask).toBeHidden();
    await expect.poll(() => page.evaluate(() => history.state?.lapSheet)).toBe(1);
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(page.locator('input[value="Gate drill at dusk"]')).toBeVisible();
  }
});

for (const how of ["a tap", "Space"] as const) {
  test(`${how} on the selected language or theme saves it over another tab's choice, once`, async ({
    page,
    context,
    guards,
  }, info) => {
    const choose = async (radio: Locator) => {
      await expect(radio).toBeChecked();
      if (how === "a tap") return press(radio, info);
      await radio.focus();
      await page.keyboard.press("Space");
    };
    await page.goto(members);
    const sheet = await openAccount(page);
    await sheet.getByRole("radio", { name: "Light" }).check();

    // Another tab picks French and dark; this one still shows English and light.
    const other = await context.newPage();
    await other.goto(members);
    await openAccount(other);
    await other.getByRole("radio", { name: "Dark" }).check();
    let refreshes = 0;
    const count = (p: Page) =>
      p.on("request", (r) => {
        if (new URL(r.url()).pathname === members && r.headers()["rsc"] === "1") refreshes += 1;
      });
    count(other);
    await toFrench(other, members);
    expect(refreshes, "a change of language").toBe(1);

    refreshes = 0;
    count(page);
    await savedAndRefreshed(page, members, () =>
      choose(sheet.getByRole("radio", { name: "English" })),
    );
    await choose(sheet.getByRole("radio", { name: "Light" }));
    expect(refreshes, "the selected language").toBe(1);

    await guards.readAll();
    await other.reload();
    await expect(heading(other, "Members")).toBeVisible();
    const again = await openAccount(other);
    await expect(again.getByRole("radio", { name: "English" })).toBeChecked();
    await expect(again.getByRole("radio", { name: "Light" })).toBeChecked();
  });
}

test("a theme chosen in the account sheet shows at once and after a reload", async ({
  page,
  guards,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(members);
  const paper = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await paper();
  const sheet = await openAccount(page);
  await expect(sheet.getByRole("radio", { name: "Same as this device" })).toBeChecked();
  await sheet.getByRole("radio", { name: "Dark" }).check();
  await expect.poll(paper).not.toBe(light);
  const dark = await paper();
  await guards.readAll();
  await page.reload();
  await expect(heading(page, "Members")).toBeVisible();
  expect(await paper()).toBe(dark);
  await expect((await openAccount(page)).getByRole("radio", { name: "Dark" })).toBeChecked();
});

test("Alliance settings opens from the account sheet, and one Back each returns the way you came", async ({
  page,
  guards,
}) => {
  await page.goto(desk);
  await guards.readAll();
  await page.goto(members);
  const sheet = await openAccount(page);
  await answered(page, guards, `${desk}/settings`, () =>
    sheet.getByRole("link", { name: "Alliance settings" }).click(),
  );
  await expect(heading(page, "Alliance settings")).toBeVisible();
  await answered(page, guards, members, () => page.goBack());
  await expect(heading(page, "Members")).toBeVisible();
  await page.goBack();
  await expect(heading(page, "Home")).toBeVisible();
});

test("an officer's preview of the board is not shown as signed in: no name, no Sign out, none of the officer's rows", async ({
  page,
  guards,
}) => {
  for (const path of ["board", "board/me"]) {
    await page.goto(`${desk}/${path}`);
    await expect(page.getByRole("banner").getByText("Members’ board")).toBeVisible();
    await sees(page.getByRole("banner"), `${A.tag} · Previewing as a member`);
    const sheet = await openAccount(page);
    await expect(sheet.getByText("Previewing as a member")).toBeVisible();
    await expect(sheet.getByText(/Signed in as/)).toHaveCount(0);
    await expect(sheet.getByText(`Officer ${A.tag}`)).toHaveCount(0);
    await expect(sheet.getByRole("button", { name: "Sign out" })).toHaveCount(0);
    await expect(sheet.getByRole("button", { name: /^Your settings/ })).toHaveCount(0);
    await expect(sheet.getByRole("link")).toHaveCount(0);
    await guards.readAll();
  }
});
