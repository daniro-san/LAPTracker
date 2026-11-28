// The desk's navigation at tablet widths (issue 720): every page the sidebar lists at 1280 (destinations,
// their views and "See what members see") is a visible link of the side rail at 768 and at 1024, with the
// same words and address. The list comes from the sidebar itself, so a view added there is checked here too.
// And the header's account sheet (issue 907): the language, and Alliance settings with one Back.
import { ALLIANCES } from "./fixtures/seed";
import { accountButton, deskFrame, expect, openAccount, signIn, test } from "./fixtures/test";

const desk = `/w/${ALLIANCES.a.slug}`;

test("every page the sidebar lists is on the rail at 768 and 1024", async ({ page, context }) => {
  await signIn(context, "a", "officer");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(desk);
  const nav = page.getByRole("navigation", { name: "Sections" });
  // Each link's words (its label, Home's count left out) and address.
  const links = await nav.getByRole("link").evaluateAll((els) =>
    els.map((a) => ({
      name: (a.querySelector("span:not([aria-hidden]):not(.sr-only)") ?? a).textContent?.trim(),
      href: a.getAttribute("href") ?? "",
    })),
  );
  expect(links.map((l) => l.name)).toEqual(
    expect.arrayContaining(["Former members", "Insights", "Caravans", "Notices", "Thefts"]),
  );
  for (const width of [768, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    for (const { name, href } of links) {
      const link = nav.locator(`a[href="${href}"]`);
      await expect(link, `${name} at ${width}`).toBeVisible();
      await expect(link).toContainText(name ?? "");
    }
  }
});

test("the header is one row, and its account sheet takes the focus, gives it back and keeps the language", async ({
  page,
  context,
}) => {
  await signIn(context, "a", "officer");
  await page.goto(`${desk}/members`);
  await deskFrame(page, ALLIANCES.a);
  const header = await page.getByRole("banner").boundingBox();
  expect(header?.height).toBeLessThanOrEqual(64);

  const sheet = await openAccount(page);
  await expect(sheet.getByRole("heading", { name: "Account" })).toBeFocused();
  await expect(sheet.getByText(`${ALLIANCES.a.tag} · ${ALLIANCES.a.name}`)).toBeVisible();
  await expect(sheet.getByRole("radio", { name: "English" })).toBeChecked();
  await expect(sheet.getByRole("radio", { name: "Same as this device" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(accountButton(page)).toBeFocused();

  await openAccount(page);
  await sheet.getByRole("radio", { name: "Français" }).check();
  const french = page.getByRole("dialog", { name: "Compte" });
  await expect(french.getByRole("radio", { name: "Français" })).toBeChecked();
  await french.getByRole("button", { name: "Fermer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Membres" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Membres" })).toBeVisible();
});

test("Alliance settings opens from the account sheet, and one Back each returns the way you came", async ({
  page,
  context,
}) => {
  await signIn(context, "a", "officer");
  await page.goto(desk);
  await page.goto(`${desk}/members`);
  const sheet = await openAccount(page);
  // In whole, before Back leaves it: the guards read every answer.
  const settings = page.waitForResponse((r) => new URL(r.url()).pathname === `${desk}/settings`);
  await sheet.getByRole("link", { name: "Alliance settings" }).click();
  await (await settings).finished();
  await expect(page.getByRole("heading", { level: 1, name: "Alliance settings" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Members" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
});
