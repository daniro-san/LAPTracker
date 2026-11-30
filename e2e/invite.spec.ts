// A new alliance's invite when the browser changes on the way back from Discord (issue 1063): the link is
// opened in Discord's own browser (context A), "Sign in with Discord" hands off to the Discord app, and
// Discord's answer comes back in the phone's browser (context B), which has none of A's cookies. B still
// signs in through the invite and goes on with the next step. A workspace sign-in that comes back in another
// browser shows its sign-in page with a line saying so. Discord is the stub (e2e/stub-server.mjs).
import type { BrowserContext, Page } from "@playwright/test";

import { BASE_URL, SERVER_ENV } from "./env";
import { ALLIANCES, INVITEES } from "./fixtures/seed";
import { expect, noError, test } from "./fixtures/test";

/** The owner's new link for the project's alliance, from /admin's invites route with the PIN. */
async function newInvite(page: Page, unionId: number): Promise<string> {
  const res = await page.request.post("/api/admin/invites", {
    headers: { "x-edit-pin": SERVER_ENV.EDIT_PIN ?? "" },
    data: { action: "create", union_id: unionId },
  });
  expect(res.status()).toBe(200);
  return new URL(((await res.json()) as { link: string }).link).pathname;
}

/**
 * Taps "Sign in with Discord" and returns the state sent to Discord's authorize page, which stands in for
 * the hand-off to the Discord app: the stub's page, where this browser stops.
 */
async function stateSentToDiscord(page: Page): Promise<string> {
  await page.getByRole("link", { name: "Sign in with Discord" }).click();
  await expect(page.getByText("Opening the Discord app…")).toBeVisible();
  return new URL(page.url()).searchParams.get("state") ?? "";
}

/** The phone's own browser: a new context with no cookie of the in-app one. */
async function phoneBrowser(context: BrowserContext): Promise<Page> {
  const other = await context.browser()?.newContext({ baseURL: BASE_URL });
  if (!other) throw new Error("no browser");
  expect(await other.cookies()).toEqual([]);
  return other.newPage();
}

test("an invite signed in from Discord's browser finishes in the phone's browser, which has none of its cookies", async ({
  context,
  page,
}, info) => {
  const alliance = INVITEES[info.project.name];
  test.skip(!alliance, "one invitee alliance per project");
  const link = await newInvite(page, alliance?.unionId ?? 0);
  await page.goto(link);
  await expect(
    page.getByRole("heading", { level: 1, name: "Set up your Officers’ Desk" }),
  ).toBeVisible();
  const state = await stateSentToDiscord(page);
  expect(state).toMatch(/^invite\./);

  const phone = await phoneBrowser(context);
  await phone.goto(`/api/w/auth/callback?code=e2e-code&state=${encodeURIComponent(state)}`);
  await expect(phone).toHaveURL(/\/w\/invite$/);
  await expect(phone.getByText("Signed in as E2E Founder.")).toBeVisible();
  await phone.getByRole("radio", { name: "E2E Hall" }).check();
  await phone.getByRole("button", { name: "Use this server" }).click();
  await expect(phone.getByText("Server: E2E Hall")).toBeVisible();
  await noError(phone);

  // The same Discord answer a second time signs nobody in: the state worked once.
  const again = await phoneBrowser(context);
  const replay = await again.goto(
    `/api/w/auth/callback?code=e2e-code&state=${encodeURIComponent(state)}`,
  );
  expect(replay?.status()).toBe(400);
  await again.context().close();
  await phone.context().close();
});

test("a workspace sign-in that comes back in another browser says so on the sign-in page, which starts again there", async ({
  context,
}) => {
  const phone = await phoneBrowser(context);
  const slug = ALLIANCES.a.slug;
  await phone.goto(`/api/w/auth/callback?code=e2e-code&state=${slug}.not-this-browsers-state`);
  await expect(phone).toHaveURL(new RegExp(`/w/${slug}\\?e=browser$`));
  await expect(
    phone.getByRole("alert").filter({ hasText: "came back in a different browser" }),
  ).toBeVisible();
  await expect(phone.getByRole("link", { name: "Sign in with Discord" })).toBeVisible();
  await phone.context().close();
});
