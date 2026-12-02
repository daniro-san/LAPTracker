// The Discord channels on Alliance settings (issues 713 and 916): each channel is one closed row that says its
// state and what a tap does, its form and longer lines are one tap away inside it, and the line about the
// webhook's name and picture is said once. Invented webhook state.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import { DiscordChannels } from "./DiscordChannels";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

const t = WORKSPACE_DICTIONARIES.en;
const html = renderToStaticMarkup(
  createElement(DiscordChannels, {
    slug: "ogs",
    saving: true,
    head: "discord.hooks.head",
    t,
    channels: [
      { channel: "leaders", state: "set", name: "leaders-room" },
      { channel: "members", state: "none", name: null },
      { channel: "shield", state: "reenter", name: null },
    ],
  }),
);
const text = (part: string) => part.replace(/<[^>]+>/g, "");
const folds = [...html.matchAll(/<details[^>]*>([\s\S]*?)<\/details>/g)].map((m) => m[0]);
const summaries = folds.map((f) => text(/<summary[^>]*>([\s\S]*?)<\/summary>/.exec(f)?.[1] ?? ""));
const insides = folds.map((f) => f.split("</summary>")[1] ?? "");

describe("the Discord channels", () => {
  it("say once, under the channels, that posts show each webhook's name and picture", () => {
    expect(html.split(t["discord.hooks.look"]).length - 1).toBe(1);
    expect(html.lastIndexOf("</details>")).toBeLessThan(html.indexOf(t["discord.hooks.look"]));
  });

  it("show each channel as a closed row: its name, its state in a few words, and what a tap does", () => {
    // Three channel rows after the how-to, none open.
    const rows = folds.slice(-3);
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(row).not.toMatch(/^<details[^>]*\bopen\b/);
    expect(summaries.slice(-3)).toEqual([
      `${t["discord.channel.leaders"]}Set · #leaders-room${t["discord.row.manage"]}▾`,
      `${t["discord.channel.members"]}${t["discord.hook.none"]}${t["discord.row.setUp"]}▾`,
      `${t["discord.channel.shield"]}${t["discord.channel.leadersOnly"]}${t["discord.row.reenter"]}${t["discord.row.setUp"]}▾`,
    ]);
  });

  it("keep the form and the longer lines inside the row, one tap away", () => {
    const [leaders, members, shield] = insides.slice(-3);
    expect(leaders).toContain(t["discord.hook.test"]);
    expect(members).toContain('id="hook-url-members"');
    expect(shield).toContain(t["discord.channel.shieldHelp"]);
    expect(shield).toContain(t["discord.hook.reenter"]);
    expect(shield).toContain('id="hook-url-shield"');
  });
});
