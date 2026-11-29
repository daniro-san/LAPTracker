// The catalog of optional posts (#713 part C, D159): an officer finds "This week in the alliance" off in
// Alliance settings → Posts, opens its fold (#975), turns it on for the leaders' channel with a title of the
// alliance's own, and the fold's summary says what is saved and when and where it goes after the save; it
// survives a reload, and the page's index counts it on. A save that fails on a later post names that post
// beside Save, opens its fold and moves focus there. The test then turns it off again, as it found it. The tick that sends the post cannot be driven here (the
// server runs on the real clock, and a tick only opens the database when something is due):
// app/api/tick/posts.test.ts drives POST /api/tick on a Monday and asserts the webhook post instead.
import { NOTICE_CHANNELS } from "./env";
import { switchWorkspaceOf } from "./fixtures/seed";
import {
  deskFrame,
  expect,
  hydrated,
  savedAndRefreshed,
  sees,
  signIn,
  test,
} from "./fixtures/test";

test("Posts: an officer turns This week in the alliance on for a channel, and it stays on after a reload", async ({
  context,
  page,
}, info) => {
  // Phone only, on the repeat's own workspace: no other test reads its posts.
  test.skip(info.project.name !== "phone", "one project changes a workspace's posts");
  const w = switchWorkspaceOf(info.repeatEachIndex);
  const leaders = (NOTICE_CHANNELS[w.slug] as { name: string }).name;
  await signIn(context, "a", "officer", `__Host-lap_ws.${w.slug}`, w.token);

  const settings = `/w/${w.slug}/settings`;
  await page.goto(settings);
  await expect(page.getByRole("heading", { level: 1, name: "Alliance settings" })).toBeVisible();
  await deskFrame(page, w);
  const card = page.getByRole("region", { name: "Posts", exact: true });
  const post = card.getByRole("group", { name: "This week in the alliance" });
  const next = post.locator("summary");
  const on = post.getByRole("checkbox", { name: "Post it" });
  const channel = post.getByRole("combobox", { name: "Channel" });
  const title = post.getByRole("textbox", { name: "Title" });

  // Off until the alliance turns it on (D159), with the members' channel not set up on this workspace. The
  // fold starts closed, and its summary says so.
  await sees(next, "Off: nothing is posted.");
  await expect(on).toBeHidden();
  await next.click();
  await hydrated(on);
  await expect(on).not.toBeChecked();
  await sees(next, "Off: nothing is posted.");
  await sees(post, "Every Monday: the calendar week starts then.");
  await expect(channel.getByRole("option", { name: "Members’ channel (not set up)" })).toHaveCount(
    1,
  );

  await on.check();
  // Never shown as saved: what is saved, then what the save changes it to.
  await sees(next, "Saved: Off: nothing is posted.");
  await sees(
    next,
    "After you save: On, but nothing is posted until the members’ channel is set up: paste its webhook under Discord, above.",
  );
  await sees(next, "Not saved yet");
  await channel.selectOption({ label: `Leaders’ channel (#${leaders})` });
  await title.fill(`${w.name} this week`);
  await sees(post, `${w.name.length + 10} of 80 characters`);
  await sees(next, `After you save: On: Every Monday, between 00:00 and 01:15 ST, in #${leaders}.`);
  await savedAndRefreshed(page, settings, () => card.getByRole("button", { name: "Save" }).click());
  await sees(card.getByRole("status"), "Saved.");

  // After a reload: closed again; on, the leaders' channel, the title, and the page's index counts it.
  await page.reload();
  await sees(next, `On: Every Monday, between 00:00 and 01:15 ST, in #${leaders}.`);
  await next.click();
  await expect(on).toBeChecked();
  await expect(channel).toHaveValue("leaders");
  await expect(title).toHaveValue(`${w.name} this week`);
  const index = page.getByRole("region", { name: "On this page" });
  await expect(index.getByRole("link", { name: "Posts 1 of 6 on", exact: true })).toBeVisible();

  // A save that stops at a later post (#975): the first goes through, the second is refused.
  await hydrated(on);
  await on.uncheck();
  const shieldUp = card.getByRole("group", { name: "Shield-up reminder" });
  await shieldUp.locator("summary").click();
  await shieldUp.getByRole("checkbox", { name: "Post it" }).check();
  await shieldUp.locator("summary").click();
  let sent = 0;
  await page.route(`**/api/w/${w.slug}/posts`, (route) =>
    ++sent === 1 ? route.continue() : route.fulfill({ status: 500, body: "{}" }),
  );
  await card.getByRole("button", { name: "Save" }).click();
  await sees(card.getByRole("alert"), "Shield-up reminder: That didn’t save. Try again.");
  await expect(shieldUp).toHaveAttribute("open", "");
  await expect(shieldUp.locator("summary")).toBeFocused();
  await sees(shieldUp.locator("summary"), "Didn’t save. Try again.");
  await sees(next, "Off: nothing is posted.");
  await page.unroute(`**/api/w/${w.slug}/posts`);

  // As the test found it: off.
  await shieldUp.getByRole("checkbox", { name: "Post it" }).uncheck();
  await expect(card.getByRole("status")).not.toContainText("Not saved yet");
  await page.reload();
  // Closed again after the reload: the summary says off, and the open row agrees.
  await sees(next, "Off: nothing is posted.");
  await next.click();
  await expect(on).not.toBeChecked();
});
