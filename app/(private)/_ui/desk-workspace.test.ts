// The desk's workspace row (issue 892): one read per request and slug, shared by the branding and the default
// language. React's `cache` is replaced by what it does in a server render: one memo per request, keyed by the
// argument; `request()` starts the next request.
import { beforeEach, describe, expect, it, vi } from "vitest";

const held = vi.hoisted(() => ({ memo: new Map<unknown, unknown>() }));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache:
    <A, R>(fn: (arg: A) => R) =>
    (arg: A) => {
      if (!held.memo.has(arg)) held.memo.set(arg, fn(arg));
      return held.memo.get(arg) as R;
    },
}));
vi.mock("@/lib/page", () => ({ withPageDb: async (fn: (db: null) => unknown) => fn(null) }));

/** Each workspace's saved row, as the database has it now. */
const saved = vi.hoisted(() => ({
  aaa: { title: "Alpha desk", language: "fr" },
  bbb: { title: "Beta desk", language: "pt-BR" },
}));
const read = vi.hoisted(() =>
  vi.fn(async (_db: unknown, slug: string) => {
    const s = saved[slug as keyof typeof saved];
    if (!s) return null;
    const row = {
      workspaceId: slug === "aaa" ? 1 : 2,
      unionId: slug === "aaa" ? 11 : 22,
      discordGuildId: "g",
      title: s.title,
      icon: null,
      accent: null,
      discordIconHash: null,
      defaultLanguage: s.language,
    };
    return { row, label: null };
  }),
);
vi.mock("@/lib/private/branding", async (original) => ({
  ...(await original<typeof import("@/lib/private/branding")>()),
  brandingRead: read,
}));

const { deskBranding, deskDefaultLanguage } = await import("./desk-workspace");

const request = () => (held.memo = new Map());

beforeEach(() => {
  request();
  read.mockClear();
  saved.aaa = { title: "Alpha desk", language: "fr" };
});

describe("the desk's workspace row (issue 892)", () => {
  it("is read once per request for the metadata, the layout, the frame and the page", async () => {
    const [meta, layout, frame, language] = await Promise.all([
      deskBranding("aaa", "Desk"),
      deskBranding("aaa", "Desk"),
      deskBranding("aaa", "Bureau"),
      deskDefaultLanguage("aaa"),
    ]);
    expect([meta?.title, layout?.title, frame?.title, language]).toEqual([
      "Alpha desk",
      "Alpha desk",
      "Alpha desk",
      "fr",
    ]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("never serves one workspace's row to another, and the next request reads the saved row again", async () => {
    expect((await deskBranding("aaa", "Desk"))?.title).toBe("Alpha desk");
    expect((await deskBranding("bbb", "Desk"))?.title).toBe("Beta desk");
    expect(await deskDefaultLanguage("bbb")).toBe("pt-BR");
    expect(read.mock.calls.map(([, slug]) => slug)).toEqual(["aaa", "bbb"]);

    // An officer of aaa saves a new title and language; the next view is a new request.
    saved.aaa = { title: "Alpha renamed", language: "en" };
    request();
    expect((await deskBranding("aaa", "Desk"))?.title).toBe("Alpha renamed");
    expect(await deskDefaultLanguage("aaa")).toBe("en");
    expect((await deskBranding("bbb", "Desk"))?.title).toBe("Beta desk");
  });
});
