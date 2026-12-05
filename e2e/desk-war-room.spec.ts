// The war room (issue 1029, D187; the `war-room` flag is on in e2e/env.ts) on the seed's two desks: Lantern
// Keep's officer starts a room with Moss Hollow invited, Moss Hollow's officer sees the invite on its own desk
// and accepts it, and the room then names Lantern Keep for Moss Hollow. Its map (PR 2) shows both alliances'
// areas as text, and Moss Hollow's own members only after "Show our members", never Lantern Keep's. Its city
// split (PR 3): Moss Hollow plans the Lv6 city at (421, 485), and the list and the map tag it; the plan saves
// as a PNG (PR 5). Both
// leave at the end, so no other
// spec sees the room (the members' board names the rooms an alliance is in). One project only: the two
// desks are shared by the projects.
import { readFile } from "node:fs/promises";

import { ALLIANCES, centreOn } from "./fixtures/seed";
import { answered, deskFrame, expect, hydrated, signIn, test } from "./fixtures/test";

const [A, B] = [ALLIANCES.a, ALLIANCES.b];

test("War room: start a room, invite an alliance, and its officers accept on their own desk", async ({
  page,
  context,
  guards,
}, info) => {
  test.skip(info.project.name !== "phone", "one project starts the room the two desks share");
  await signIn(context, "a", "officer");
  await page.goto(`/w/${A.slug}/war-room`);
  await expect(page.getByRole("heading", { level: 1, name: "War room" })).toBeVisible();
  await deskFrame(page, A);
  await page.getByLabel("Alliance to invite").selectOption({ label: `[${B.tag}] ${B.name}` });
  const start = page.getByRole("button", { name: "Start the room" });
  await hydrated(start);
  await answered(page, guards, `/api/w/${A.slug}/war-room`, () => start.click());
  await expect(
    page.getByRole("heading", { level: 1, name: "War room, only your alliance so far" }),
  ).toBeVisible();
  await expect(page.getByText(`invited by [${A.tag}]`)).toBeVisible();

  // Moss Hollow's officer, on Moss Hollow's desk.
  await context.clearCookies();
  await signIn(context, "b", "officer");
  await page.goto(`/w/${B.slug}/war-room`);
  await expect(page.getByText(`[${A.tag}] invites your alliance to a war room.`)).toBeVisible();
  const accept = page.getByRole("button", { name: "Accept" });
  await hydrated(accept);
  await answered(page, guards, `/api/w/${B.slug}/war-room`, () => accept.click());
  await expect(
    page.getByRole("heading", { level: 1, name: `War room with [${A.tag}]` }),
  ).toBeVisible();

  // The map: both alliances' last known areas, the viewer's own included; no member until asked, and then
  // only the viewer's own.
  await expect(page.getByRole("heading", { level: 2, name: "The room’s map" })).toBeVisible();
  // Each alliance's centre and size from the newest daily roster, as the row prints them.
  for (const side of ["a", "b"] as const) {
    const { x, y, count } = centreOn(side, "9999-12-31");
    const row = page.getByRole("listitem").filter({ hasText: `[${ALLIANCES[side].tag}]` });
    await expect(
      row.getByText(`Last known area: X ${Math.round(x)}, Y ${Math.round(y)} · ${count} members`, {
        exact: true,
      }),
    ).toBeVisible();
  }
  await expect(page.getByText("Our members are hidden on this map.")).toBeVisible();
  const html = async () => await page.content();
  const anyOf = (names: readonly string[], text: string) => names.some((n) => text.includes(n));
  expect(anyOf(B.names, await html())).toBe(false);
  await page.getByRole("link", { name: "Show our members" }).click();
  await expect(page).toHaveURL(/\?members=1$/);
  await expect(page.getByRole("link", { name: "Hide our members" })).toBeVisible();
  expect(anyOf(B.names, await html())).toBe(true);
  expect(anyOf(A.names, await html())).toBe(false);

  // The city split: Moss Hollow plans the Lv6 city at X 421, Y 485; the list says so in words, and the map
  // frames the city with Moss Hollow's tag in its own colour.
  const city = page.getByLabel("City to plan");
  await city.selectOption({ label: "Lv6 · X 421, Y 485" });
  const plan = page.getByRole("button", { name: "Plan this city" });
  await hydrated(plan);
  await answered(page, guards, `/api/w/${B.slug}/war-room`, () => plan.click());
  const planned = page.locator('[data-planned-city="planned"]');
  await expect(planned).toHaveCount(1);
  await expect(planned.getByText("Lv6 · X 421, Y 485", { exact: true })).toBeVisible();
  await expect(planned.getByText(`Planned for [${B.tag}]`, { exact: true })).toBeVisible();
  await expect(page.locator('[data-city-tag="own"]')).toHaveText(`[${B.tag}]`);

  // The city plan as a picture (PR 5): one PNG, made in the browser and saved.
  const picture = page.getByRole("button", { name: "Save the city plan as a picture" });
  await hydrated(picture);
  const download = page.waitForEvent("download");
  await picture.click();
  const png = await download;
  expect(png.suggestedFilename()).toMatch(/^war-room-\d+-cities\.png$/);
  const bytes = await readFile(await png.path());
  expect(bytes.subarray(1, 4).toString()).toBe("PNG");

  // Both leave, Moss Hollow first, then Lantern Keep: the room is deleted with the last one.
  const leaveRoom = async (slug: string) => {
    // Leave asks once first, in a sheet; its "Leave the room" is the one that sends.
    const button = page.getByRole("button", { name: "Leave the room" });
    await hydrated(button);
    await button.click();
    const ask = page.getByRole("alertdialog");
    await expect(ask.getByRole("button", { name: "Not now" })).toBeFocused();
    const yes = ask.getByRole("button", { name: "Leave the room" });
    await answered(page, guards, `/api/w/${slug}/war-room`, () => yes.click());
    await expect(page.getByText("Your alliance is in no war room yet.")).toBeVisible();
  };
  await leaveRoom(B.slug);
  await context.clearCookies();
  await signIn(context, "a", "officer");
  await page.goto(`/w/${A.slug}/war-room`);
  await page
    .getByRole("link", { name: /^War room/ })
    .last()
    .click();
  await leaveRoom(A.slug);
});
