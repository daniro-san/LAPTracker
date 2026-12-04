import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { en } from "@/lib/copy";

const flag = vi.hoisted(() => ({ on: true }));
vi.mock("@/lib/flags", () => ({ isOn: async () => flag.on }));

const { RequestDeskLink } = await import("./RequestDeskLink");

const render = async () =>
  renderToStaticMarkup(await RequestDeskLink({ unionId: 67110992, copy: en }));

describe("RequestDeskLink (issue 1244)", () => {
  it("opens the request form with this alliance picked, while the flag is on", async () => {
    flag.on = true;
    const html = await render();
    expect(html).toContain('href="/w/request?alliance=67110992"');
    expect(html).toContain(en.alliancePage.requestDesk);
  });

  it("is not drawn while the flag is off", async () => {
    flag.on = false;
    expect(await render()).toBe("");
  });
});
