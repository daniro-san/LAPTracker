import { DrizzleQueryError } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { UNLISTED } from "./analytics/exception";
import { ADMIN_WEBHOOK, TEST_ENV, testContext } from "./app-context.test-helpers";
import { minutes, T0 } from "./collector.test-helpers";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { insertAppError, purgeOldAppErrors } from "./repo/app-errors";
import { reportError, type Report } from "./report-error";
import { appErrors, workspaces } from "./schema";

const db = await openTestDb();
const HOUR = 60 * 60_000;
const ON = { ...TEST_ENV, VERCEL_ENV: "production", POSTHOG_KEY: "phc_test" };
// Invented values: a photo id, coordinates 98765/54321, a last-online time and a daily tech of 4321.
const AVATAR = "https://phs-image.globallap.com/head/7a1b9c.png";
const LEAKS = ["98765", "54321", "2026-11-20", "4321", "7a1b9c", "globallap"];

/** The $exception events' properties PostHog was sent. */
const exceptions = (posts: { url: string; body: Record<string, unknown> }[]) =>
  posts
    .filter((p) => p.url === "https://us.i.posthog.com/batch/")
    .flatMap((p) => p.body.batch as { event: string; properties: Record<string, unknown> }[])
    .filter((e) => e.event === "$exception")
    .map((e) => e.properties);

// The one-row-a-second limiter lives on the module, per instance: each test gets a fresh instance.
let recordAppError: (typeof import("./app-errors"))["recordAppError"];
beforeEach(async () => {
  vi.resetModules();
  ({ recordAppError } = await import("./app-errors"));
  await truncateAll(db);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(() => vi.restoreAllMocks());

describe("app errors", () => {
  it("sends $exception with the workspace and alliance under a workspace's slug, none for an unknown one (issue 452)", async () => {
    await db
      .insert(workspaces)
      .values({ unionId: 67111155, slug: "ogs", discordGuildId: "1", leaderRoleIds: ["2"] });
    const { ctx, posts } = testContext(db, {
      ...TEST_ENV,
      VERCEL_ENV: "production",
      POSTHOG_KEY: "phc_test",
    });
    const sent = () =>
      posts
        .filter((p) => p.url === "https://us.i.posthog.com/batch/")
        .map((p) => (p.body.batch as { properties: Record<string, unknown> }[])[0]?.properties);
    for (const [slug, route] of [
      ["ogs", "/w/[slug]/thefts"],
      ["nope", "/api/w/[slug]/calendar"],
    ] as const) {
      await recordAppError(ctx, {
        route,
        kind: "render",
        digest: null,
        error: new TypeError(),
        slug,
      });
    }
    await vi.waitFor(() => expect(sent()).toHaveLength(2));
    const known = sent().find((p) => p?.route === "/w/[slug]/thefts");
    const unknown = sent().find((p) => p?.route === "/api/w/[slug]/calendar");
    expect(known).toMatchObject({ workspace: "ogs", alliance: "OGs" });
    expect(unknown).not.toHaveProperty("workspace");
    expect(unknown).not.toHaveProperty("alliance");
  });

  it("sends the route pattern, the error's class and frames, the release and the commit, and no private value (issue 781)", async () => {
    vi.stubEnv("BUILD_VERSION", "v5.70.0");
    const commit = "959b8851a0c4e2f7d3b6a9e1c5f0d2b4a6c8e0f1";
    const { ctx, posts } = testContext(db, { ...ON, VERCEL_GIT_COMMIT_SHA: commit });
    const error = new RangeError("Bad row: x=98765 y=54321");
    await recordAppError(ctx, {
      route: "/w/[slug]/members",
      kind: "render",
      digest: null,
      error,
      slug: "ogs",
    });
    await vi.waitFor(() => expect(exceptions(posts)).toHaveLength(1));
    const [sent] = exceptions(posts);
    expect(sent).toMatchObject({
      $exception_list: [{ type: "RangeError", stacktrace: { type: "raw" } }],
      route: "/w/[slug]/members",
      release: "v5.70.0",
      commit,
    });
    // The slug's workspace does not exist here, so no `workspace`; never a private value.
    for (const leak of ["98765", "54321", '"ogs"'])
      expect(JSON.stringify(sent)).not.toContain(leak);
    vi.unstubAllEnvs();
  });

  it("stores the request's slug in a slug's shape only, for /admin's errors by workspace (D144)", async () => {
    const { ctx, clock } = testContext(db);
    for (const [i, slug] of ["ogs", "Not A Slug!", undefined].entries()) {
      clock.now = new Date(T0.getTime() + i * minutes(5));
      await recordAppError(ctx, {
        route: "/w/[slug]/thefts",
        kind: "render",
        digest: null,
        error: new Error(),
        ...(slug && { slug }),
      });
    }
    const rows = await db
      .select({ slug: appErrors.workspaceSlug })
      .from(appErrors)
      .orderBy(appErrors.id);
    expect(rows.map((r) => r.slug)).toEqual(["ogs", null, null]);
  });

  it("stores and sends to PostHog an error with its private roster values replaced (D115, 2026-11-21)", async () => {
    const { ctx, posts } = testContext(db, ON);
    const parsed = z.object({ x: z.number() }).safeParse({ x: "98765" }, { reportInput: true });
    const error = new Error(
      [
        `Bad row: x=98765 y=54321 last_online_at=2026-11-20T10:00:00Z daily_tech=4321 ${AVATAR}`,
        `{"nick_name":"Invented Bramble","x":98765,"lastOnlineAt":"2026-11-20T10:00:00Z","daily_tech":4321,"avatar_url":"${AVATAR}"}`,
        "Key (union_id, y)=(67111155, 54321) already exists.",
      ].join("\n"),
      { cause: parsed.error },
    );
    await recordAppError(ctx, { route: "/w/[slug]/thefts", kind: "render", digest: null, error });
    await vi.waitFor(() => expect(exceptions(posts)).toHaveLength(1));
    const [row] = await db.select().from(appErrors);
    const stored = JSON.stringify(row?.detail);
    const [sent] = exceptions(posts);
    for (const text of [stored, JSON.stringify(sent)])
      for (const leak of LEAKS) expect(text).not.toContain(leak);
    // The name is public: /admin/errors keeps it; PostHog never gets it (a fixed description, issue 979).
    expect(JSON.stringify(sent)).not.toContain("Invented Bramble");
    expect(stored).toContain("Bad row: x=… y=… last_online_at=… daily_tech=… …");
    expect(stored).toContain('\\"nick_name\\":\\"Invented Bramble\\"');
    expect(stored).toContain("Key (union_id, y)=(67111155, …) already exists.");
    expect(stored).toContain('\\"path\\": [\\n      \\"x\\"\\n    ]');
    // The app sends no Discord alert of its own (PostHog does, D115).
    expect(posts.filter((p) => p.url === ADMIN_WEBHOOK)).toHaveLength(0);
    // PostHog's $exception: a fixed description, the frames (this test's file is not the build's, so each
    // keeps only its kind), not handled for a render error.
    const frame = {
      platform: "node:javascript",
      function: "?",
      filename: "<other>",
      in_app: false,
    };
    expect(sent).toMatchObject({
      $exception_list: [
        {
          type: "Error",
          value: UNLISTED,
          mechanism: { handled: false },
          stacktrace: { type: "raw", frames: expect.arrayContaining([frame]) },
        },
      ],
      error_source: "other",
      kind: "render",
      route: "/w/[slug]/thefts",
      section: "thefts",
    });
  });

  it("keeps a failed query's parameters (an officer's text) out of the row and PostHog", async () => {
    const { ctx, posts } = testContext(db, ON);
    // An officer's text of two lines: the second starts like a stack frame.
    const text = "Invented Bramble wrote this notice\nat 8pm in the hall";
    // Drizzle's own error, should one get past lib/query-errors.ts: the redactor still holds.
    const query = "insert into app_errors (at, route, message) values (now(), $1, null)";
    const error = new DrizzleQueryError(query, [text], new Error("null value"));
    expect(error.message).toContain(`params: ${text}`);
    await recordAppError(ctx, {
      route: "/api/w/[slug]/notices",
      kind: "route",
      digest: null,
      error,
    });
    await vi.waitFor(() => expect(exceptions(posts)).toHaveLength(1));
    const [row] = await db.select().from(appErrors);
    for (const kept of [JSON.stringify(row?.detail), JSON.stringify(exceptions(posts))])
      for (const leak of ["Invented Bramble", "8pm"]) expect(kept).not.toContain(leak);
    expect(row?.detail).toMatchObject({
      message: expect.stringMatching(/^Failed query: insert into app_errors .*\nparams: …$/s),
      // The stack keeps its real frames only.
      stack: expect.stringMatching(/^at .+:\d+:\d+\)?$/m),
    });
  });

  it("sends a handled error to PostHog once, with no row", async () => {
    const { ctx, posts } = testContext(db, ON);
    reportError(ctx, {
      route: "/api/tick",
      kind: "workspaces.purge_failed",
      error: new TypeError(`boom: x=98765 y=54321 daily_tech=4321 ${AVATAR}`),
    });
    // Outside a request the send starts at once and posts before its first await: one call, one post.
    expect(exceptions(posts)).toHaveLength(1);
    expect(exceptions(posts)[0]).toMatchObject({
      $exception_list: [{ type: "TypeError", value: UNLISTED, mechanism: { handled: true } }],
      kind: "workspaces.purge_failed",
      route: "/api/tick",
    });
    for (const leak of LEAKS) expect(JSON.stringify(exceptions(posts))).not.toContain(leak);
    expect(await db.select().from(appErrors)).toHaveLength(0);
    expect(posts.filter((p) => p.url === ADMIN_WEBHOOK)).toHaveLength(0);
  });

  it("sends a message whole only for a QueryError's flag and exact shape, else its fixed description (issue 979)", () => {
    const { ctx, posts } = testContext(db, ON);
    const flagged = (message: string) => Object.assign(new Error(message), { databaseDown: true });
    const errors = [
      // A QueryError's own message, sent whole.
      flagged("Database query failed: select members (08006)"),
      // Its shape with no flag, and the flag with a message not exactly its shape.
      new Error("Database query failed: select members (08006)"),
      flagged("Database query failed: select members (08006) Bramble"),
    ];
    for (const error of errors)
      reportError(ctx, { route: "/api/tick", kind: "tick.failed", error });
    expect(
      exceptions(posts).map((p) => (p.$exception_list as { value: string }[])[0]?.value),
    ).toEqual([
      "Database query failed: select members (08006)",
      "database query failed",
      "database query failed",
    ]);
  });

  it("purges rows older than 30 days (D115, 2026-11-21)", async () => {
    const now = new Date(T0.getTime() + 60 * 24 * HOUR);
    for (const days of [31, 29]) {
      const at = new Date(now.getTime() - days * 24 * HOUR);
      await insertAppError(db, { at, route: "/x", digest: null, message: `route Error ${days}` });
    }
    expect(await purgeOldAppErrors(db, now)).toBe(1);
    const rows = await db.select({ message: appErrors.message }).from(appErrors);
    expect(rows).toEqual([{ message: "route Error 29" }]);
  });
});

// INVARIANT app-errors.private-redacted is enforced by behaviour: the stored detail and the PostHog
// payload of a recorded error are checked for leaks in the first test above; a handled error's PostHog payload is checked in "sends a handled error to PostHog once".
describe("one private-field redactor on every error's way out (D115, 2026-11-21)", () => {
  // The type is the guard: `pnpm typecheck` fails if any line marked @ts-expect-error stops being an error.
  it("lib/private's report context takes only a listed module and its own code, nothing else (D71)", () => {
    const report = vi.fn<Report>();
    const name: string = "Invented Bramble";
    const error = new Error("boom");
    // @ts-expect-error a free-string kind could carry a member's name
    report(error, { route: "lib/private/read-status.ts", kind: `w.read_status.failed ${name}` });
    report(error, {
      route: "lib/private/read-status.ts",
      kind: "w.read_status.failed",
      // @ts-expect-error an extra key could carry the workspace or a member
      slug: "ogs",
    });
    // @ts-expect-error a code that belongs to another module
    report(error, { route: "lib/private/read-status.ts", kind: "w.webhook.open_failed" });
    report(error, { route: "lib/private/read-status.ts", kind: "w.read_status.failed" });
    expect(report.mock.calls.at(-1)?.[1]).toEqual({
      route: "lib/private/read-status.ts",
      kind: "w.read_status.failed",
    });
  });
});
