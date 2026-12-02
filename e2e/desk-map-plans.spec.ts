// The desk's map plans (issue 1029, D176; the `map-planner` flag is on in e2e/env.ts) on Lantern Keep's seed:
// an officer makes a KvK plan, is refused a spot on the castle (issue 1076), places a spot with a tap in the
// mud, is refused a typed X off the map (the field shows the real X again), adds the next one beside it, keeps
// the first for a member, saves, sees it again after a reload, exports the PNG, deletes the plan and takes the
// delete back; a plan started from last known places lists who has none until they are kept in a spot
// (issue 1092; the seed has no tracker history, so no place names a server and the form asks before it starts,
// issue 1099); and Expand (issue 1071) gives the map the whole window and gives it back as it was. Issue 1135: a
// removed highest number is never given again after a reload, and a save from a page older than the app (its
// spots with no number) says to reload. Each window
// makes its own plans, so the two projects never share one.
import type { Page } from "@playwright/test";

import { ALLIANCES } from "./fixtures/seed";
import {
  answered,
  deskFrame,
  expect,
  hydrated,
  leave,
  signIn,
  test,
  type Guards,
} from "./fixtures/test";

const A = ALLIANCES.a;
const desk = `/w/${A.slug}`;
const api = `/api/w/${A.slug}/map-plans`;
const member = A.names[0] as string;

test.beforeEach(async ({ context }) => {
  await signIn(context, "a", "officer");
});

/** Makes a KvK plan from the list (empty, or from last known places, answering the server choice with
 * `choose`) and opens it. */
async function makePlan(
  page: Page,
  guards: Guards,
  name: string,
  start = "Start empty",
  choose: string | null = null,
) {
  await page.goto(`${desk}/plans`);
  await expect(page.getByRole("heading", { level: 1, name: "Map plans" })).toBeVisible();
  await deskFrame(page, A);
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "KvK", exact: true }).click();
  await page.getByRole("button", { name: start, exact: true }).click();
  const create = page.getByRole("button", { name: "Create plan" });
  await hydrated(create);
  await answered(page, guards, api, () => create.click());
  if (choose) {
    await expect(page.locator("[data-plan-server]")).toContainText(/names a server/);
    const pick = page.getByRole("button", { name: choose, exact: true });
    await answered(page, guards, api, () => pick.click());
  }
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("Map plans: make a KvK plan, place and keep spots, save, export, delete and undo", async ({
  page,
  guards,
}, info) => {
  const name = `Front row ${info.project.name} ${info.repeatEachIndex}`;
  await makePlan(page, guards, name);

  // An empty plan opens with Add spots on: a tap places spot 1, "next to it" places spot 2 in the row.
  await expect(page.getByRole("button", { name: "Add spots" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const plot = page.locator("[data-plan-plot]");
  await hydrated(page.getByRole("button", { name: "Fit" }));
  // Fit opens on the castle and the mud: a tap on the castle places nothing and says why (issue 1076).
  await plot.click();
  await expect(page.getByText("Not allowed here: on the castle.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Spots (0)" })).toBeVisible();
  const box = await plot.boundingBox();
  await plot.click({ position: { x: (box?.width ?? 0) * 0.2, y: (box?.height ?? 0) * 0.2 } });
  await expect(page.getByRole("heading", { name: /^1\. Spot at X \d+, Y \d+$/ })).toBeVisible();
  // A typed place the game refuses: the field shows the spot's real X again, and the reason stays when an
  // unchanged Y is left (issue 1076).
  const x = page.getByLabel("X", { exact: true });
  const was = await x.inputValue();
  await x.fill("1");
  await x.press("Enter");
  await expect(page.getByText("Not allowed here: off the map.")).toBeVisible();
  await expect(x).toHaveValue(was);
  await page.getByLabel("Y", { exact: true }).press("Enter");
  await expect(page.getByText("Not allowed here: off the map.")).toBeVisible();
  await page.getByLabel("Kept for").selectOption({ label: member });
  await page.getByRole("button", { name: "Add a spot next to it" }).click();
  // The spots as text are one tap away under the map (issue 1113).
  await page.getByRole("heading", { level: 2, name: "Spots (2)" }).click();
  const list = page.getByRole("list").filter({ hasText: "Free" });
  await expect(list.getByRole("button")).toHaveCount(2);
  await expect(list.getByRole("button").first()).toContainText(member);

  await answered(page, guards, api, () => page.getByRole("button", { name: "Save plan" }).click());
  await expect(page.getByText("Saved.")).toBeVisible();
  await leave(guards, () => page.reload());
  await page.getByRole("heading", { level: 2, name: "Spots (2)" }).click();
  await expect(page.getByRole("list").filter({ hasText: member })).toBeVisible();

  const download = page.waitForEvent("download");
  await hydrated(page.getByRole("button", { name: "Export PNG" }));
  await page.getByRole("button", { name: "Export PNG" }).click();
  expect((await download).suggestedFilename()).toMatch(/^map-plan-\d+\.png$/);

  await page.getByRole("button", { name: "Delete plan" }).click();
  const ask = page.getByRole("alertdialog", { name: "Delete this plan?" });
  await answered(page, guards, api, () =>
    ask.getByRole("button", { name: "Delete", exact: true }).click(),
  );
  await expect(page.getByText("Plan deleted.")).toBeVisible();
  await expect(page.getByRole("link", { name })).toHaveCount(0);
  const undo = page.getByRole("button", { name: "Undo" });
  await hydrated(undo);
  await answered(page, guards, api, () => undo.click());
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
});

test("Map plans: a removed highest number is never given again, and an outdated page says to reload", async ({
  page,
  guards,
}, info) => {
  const name = `Numbers ${info.project.name} ${info.repeatEachIndex}`;
  await makePlan(page, guards, name);
  const plot = page.locator("[data-plan-plot]");
  await hydrated(page.getByRole("button", { name: "Fit" }));
  const box = await plot.boundingBox();
  await plot.click({ position: { x: (box?.width ?? 0) * 0.2, y: (box?.height ?? 0) * 0.2 } });
  const next = page.getByRole("button", { name: "Add a spot next to it" });
  await next.click();
  await expect(page.getByRole("heading", { name: /^2\. Spot at/ })).toBeVisible();
  await page.getByRole("button", { name: "Remove spot" }).click();
  const save = page.getByRole("button", { name: "Save plan" });
  await answered(page, guards, api, () => save.click());
  await expect(page.getByText("Saved.")).toBeVisible();
  await leave(guards, () => page.reload());

  // After the reload, spot 1's neighbour is 3: number 2 was given and removed.
  await expect(page.locator("[data-plan-gaps]")).toContainText("Not in use: 2.");
  await page.getByRole("heading", { level: 2, name: "Spots (1)" }).click();
  await page.getByRole("list").filter({ hasText: "Free" }).getByRole("button").click();
  await hydrated(next);
  await next.click();
  await expect(page.getByRole("heading", { name: /^3\. Spot at/ })).toBeVisible();

  // A page from before issue 1118 sent spots with no number: the route refuses it, and the page says why.
  await page.route(`**${api}`, (route) => {
    const body = route.request().postDataJSON() as { items: object[] };
    const items = body.items.map((s) => ({ ...s, n: undefined }));
    return route.continue({ postData: JSON.stringify({ ...body, items }) });
  });
  await answered(page, guards, api, () => save.click());
  await expect(page.getByText(/^This page is out of date/)).toBeVisible();
  await page.unroute(`**${api}`);
});

test("Map plans: a plan started from last known places lists who has none until Add member places them", async ({
  page,
  guards,
}, info) => {
  const name = `From places ${info.project.name} ${info.repeatEachIndex}`;
  await makePlan(page, guards, name, "Start from last known places", "Start and list everyone");
  await expect(page.getByText(/^Started from members’ last known places: nobody/)).toContainText(
    "No member’s newest place named a server",
  );
  const left = page.locator("[data-plan-left]");
  await expect(left).toContainText(member);
  await expect(left).toContainText("(no known place in the last 14 days)");
  // Add member lists who is on no spot; a pick places them on the map, kept for them (issue 1113).
  await hydrated(page.getByRole("button", { name: "Fit" }));
  await page.getByRole("button", { name: "Add member" }).click();
  await page.locator("[data-plan-add-member]").getByRole("button", { name: member }).click();
  await expect(page.getByLabel("Kept for")).toHaveValue(/\d+/);
  await expect(left).not.toContainText(member);
});

test("Map plans: a second finger during a drag cancels it, and the piece stays where it was", async ({
  page,
  guards,
}, info) => {
  // Two fingers at once need the browser's touch input (CDP): the phone window only.
  test.skip(info.project.name !== "phone", "multi-touch is driven through Chromium's CDP");
  await makePlan(page, guards, `Two fingers ${info.project.name} ${info.repeatEachIndex}`);
  const plot = page.locator("[data-plan-plot]");
  await hydrated(page.getByRole("button", { name: "Fit" }));
  const box = (await plot.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  await plot.click({ position: { x: box.width * 0.3, y: box.height * 0.3 } });
  const head = page.getByRole("heading", { name: /^1\. Spot at X \d+, Y \d+$/ });
  const was = await head.textContent();
  // The whole plot in the window, clear of the bottom bar, so both fingers land on it.
  await plot.evaluate((el) => el.scrollIntoView({ block: "start" }));
  const on = (await plot.boundingBox()) ?? box;
  const piece = (await page.locator("[data-piece-at]").first().boundingBox()) ?? box;
  const at = { x: piece.x + piece.width / 2, y: piece.y + piece.height / 2 };
  const cdp = await page.context().newCDPSession(page);
  const touch = (
    type: "touchStart" | "touchMove" | "touchEnd",
    points: { x: number; y: number }[],
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map((p, id) => ({ ...p, id })),
    });
  const held = { x: at.x, y: at.y + 50 };
  await touch("touchStart", [at]);
  for (const dy of [10, 30, 50]) await touch("touchMove", [{ x: at.x, y: at.y + dy }]);
  await expect(page.locator("[data-plan-origin]")).toHaveCount(1);
  // The second finger lands on the map: the drag ends where it began, with no footprint left.
  await touch("touchStart", [held, { x: on.x + on.width * 0.7, y: on.y + on.height * 0.7 }]);
  await expect(page.locator("[data-plan-origin]")).toHaveCount(0);
  await expect(page.locator("[data-aim]")).toHaveCount(0);
  await touch("touchMove", [
    { x: at.x, y: at.y + 80 },
    { x: on.x + on.width * 0.7, y: on.y + on.height * 0.6 },
  ]);
  await touch("touchEnd", []);
  await expect(head).toHaveText(was ?? "");
});

test("Map plans: Expand gives the map the whole window and Close or Escape gives it back as it was", async ({
  page,
  guards,
}, info) => {
  // The browser refuses real fullscreen: the expanded layer is used without a word about it.
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new TypeError("refused"));
  });
  await makePlan(page, guards, `Wide view ${info.project.name} ${info.repeatEachIndex}`);
  const expand = page.getByRole("button", { name: "Expand", exact: true });
  const layer = page.locator("[data-map-expanded]");
  const axes = page.getByText(/^Map squares: /);
  const overflow = () => page.evaluate(() => getComputedStyle(document.documentElement).overflow);
  await hydrated(expand);
  await page.getByRole("button", { name: "Zoom in" }).click();
  const before = await axes.textContent();
  const scroll = await overflow();

  await expand.click();
  await expect(layer).toBeVisible();
  expect(await layer.boundingBox()).toMatchObject({ x: 0, y: 0, ...page.viewportSize() });
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
  expect(await overflow()).toBe("hidden");
  // The view is kept: still zoomed in, and the controls work in the layer.
  await expect(page.getByRole("button", { name: "Fit" })).toHaveAttribute("aria-pressed", "false");
  await layer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(layer).toHaveCount(0);
  await expect(axes).toHaveText(before ?? "");
  expect(await overflow()).toBe(scroll);

  await expand.click();
  await expect(layer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(layer).toHaveCount(0);
  await expect(axes).toHaveText(before ?? "");
});
