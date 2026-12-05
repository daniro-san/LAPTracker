// The server's PostHog events (D115), with a stand-in fetch: nothing leaves the machine.
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  captureServer,
  eventWorkspace,
  SERVER_DISTINCT_ID,
  stackFrames,
  wireProperties,
  type ServerEvent,
} from "./server";

const ON = { VERCEL_ENV: "production", POSTHOG_KEY: "phc_test" };
const EVENTS: ServerEvent[] = [
  {
    event: "$exception",
    properties: {
      name: "TypeError",
      kind: "render",
      route: "/w/[slug]",
      message: "Cannot read properties of undefined (reading 'map')",
      stack:
        "at render (/var/task/.next/server/app/page.js:1:2045)\nat async Page (node:internal/x:3:4)",
      handled: false,
      section: "home",
    },
  },
  {
    event: "$ai_generation",
    properties: {
      model: "openai/gpt-oss-120b",
      inputTokens: 210,
      outputTokens: 95,
      latencyMs: 840,
      fallback: false,
      error: null,
      traceId: "t-1",
    },
  },
  { event: "discord_command_used", properties: { command: "translate_for_me" } },
];

describe("server events (D115)", () => {
  it("send one batch with the fixed id and no person, only when analytics is on", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response("{}"));
    await captureServer({ VERCEL_ENV: "preview", POSTHOG_KEY: "phc_test" }, fetcher, EVENTS);
    await captureServer({ VERCEL_ENV: "production" }, fetcher, EVENTS);
    expect(fetcher).not.toHaveBeenCalled();
    await captureServer(ON, fetcher, EVENTS, new Date("2026-11-17T10:00:00Z"));
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe("https://us.i.posthog.com/batch/");
    const body = JSON.parse(String(init?.body)) as {
      api_key: string;
      batch: { distinct_id: string; properties: Record<string, unknown> }[];
    };
    expect(body.api_key).toBe("phc_test");
    expect(body.batch.map((e) => e.distinct_id)).toEqual(Array(3).fill(SERVER_DISTINCT_ID));
    expect(body.batch.every((e) => e.properties.$process_person_profile === false)).toBe(true);
  });

  it("never fail the caller when PostHog does not answer", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Promise.reject(new Error("down")));
    await expect(captureServer(ON, fetcher, EVENTS)).resolves.toBeUndefined();
  });

  it("carry codes, enums and counts only: an AI generation has no prompt or output; an error is PostHog's shape", () => {
    // The build's chunk-id map names the page's chunk (see "server stack frames" below).
    (globalThis as { _posthogChunkIds?: unknown })._posthogChunkIds = {
      "Error\n    at /var/task/.next/server/app/page.js:1:1": "c-page",
    };
    const [error, ai, command] = EVENTS.map(wireProperties);
    delete (globalThis as { _posthogChunkIds?: unknown })._posthogChunkIds;
    expect(ai).toEqual({
      $process_person_profile: false,
      $lib: "laptracker-server",
      $ai_provider: "groq",
      $ai_model: "openai/gpt-oss-120b",
      $ai_input_tokens: 210,
      $ai_output_tokens: 95,
      $ai_latency: 0.84,
      $ai_is_error: false,
      $ai_error: null,
      $ai_trace_id: "t-1",
      fallback: false,
    });
    for (const key of ["$ai_input", "$ai_output_choices", "$ai_output", "$ai_base_url"]) {
      expect(ai).not.toHaveProperty(key);
    }
    // The message arrives already redacted and scrubbed (lib/report-error.ts); frames outermost first.
    expect(error).toMatchObject({
      $exception_list: [
        {
          type: "TypeError",
          value: "Cannot read properties of undefined (reading 'map')",
          mechanism: { handled: false, synthetic: false },
          stacktrace: {
            type: "raw",
            frames: [
              // Issue 979: another file keeps only its kind; no function name the engine did not write.
              { platform: "node:javascript", function: "?", filename: "<other>", in_app: false },
              {
                platform: "node:javascript",
                function: "?",
                filename: "/var/task/.next/server/app/page.js",
                lineno: 1,
                colno: 2045,
                chunk_id: "c-page",
                in_app: true,
              },
            ],
          },
        },
      ],
      $exception_level: "error",
      error_source: "app",
      kind: "render",
      route: "/w/[slug]",
      section: "home",
    });
    expect(command).toMatchObject({ command: "translate_for_me" });
  });

  it("say which workspace and alliance they came from, and only then (issue 452)", () => {
    const where = eventWorkspace({ slug: "ogs", alliance: { tag: "OGs" } });
    expect(where).toEqual({ workspace: "ogs", alliance: "OGs" });
    for (const e of EVENTS) expect(wireProperties({ ...e, where })).toMatchObject(where);
    for (const props of EVENTS.map(wireProperties)) {
      expect(props).not.toHaveProperty("workspace");
      expect(props).not.toHaveProperty("alliance");
    }
  });

  it("send an alliance link's open with its workspace and alliance only, on no person (issue 1064)", () => {
    const where = { workspace: "ogs", alliance: "OGs" };
    const opened: ServerEvent = { event: "alliance_link_opened", properties: {}, where };
    expect(wireProperties(opened)).toEqual({
      $process_person_profile: false,
      $lib: "laptracker-server",
      area: "workspace",
      ...where,
    });
    // @ts-expect-error the link's secret never rides on the event
    const leak: ServerEvent = { event: "alliance_link_opened", properties: { k: "s3cret" }, where };
    expect(leak.event).toBe("alliance_link_opened");
    // @ts-expect-error an open always names its workspace
    const nowhere: ServerEvent = { event: "alliance_link_opened", properties: {} };
    expect(nowhere.event).toBe("alliance_link_opened");
  });

  it("send a phone share's start and failure with a reason code only (issue 781)", () => {
    const where = { workspace: "ogs", alliance: "OGs" };
    const failed: ServerEvent = {
      event: "ws_share_target_failed",
      properties: { reason: "read" },
      where,
    };
    expect(wireProperties(failed)).toEqual({
      $process_person_profile: false,
      $lib: "laptracker-server",
      area: "workspace",
      reason: "read",
      ...where,
    });
    const started: ServerEvent = { event: "ws_share_target_started", properties: {} };
    expect(wireProperties(started)).not.toHaveProperty("reason");
    const leak: ServerEvent = {
      event: "ws_share_target_failed",
      // @ts-expect-error a reason is a closed code, never what was read
      properties: { reason: "Bramble 1,234" },
    };
    expect(leak.event).toBe("ws_share_target_failed");
  });

  it("send a caravan save's standby as a boolean, and no standby on other writes (issue 1064)", () => {
    const where = { workspace: "ogs", alliance: "OGs" };
    const save = (standby?: boolean): ServerEvent => ({
      event: "ws_action",
      person: "ws_0123",
      properties: { feature: "caravan", action: "save", ...(standby !== undefined && { standby }) },
      where,
    });
    expect(wireProperties(save(true))).toMatchObject({ feature: "caravan", standby: true });
    expect(wireProperties(save(false))).toMatchObject({ feature: "caravan", standby: false });
    expect(wireProperties(save())).not.toHaveProperty("standby");
  });
});

describe("server stack frames in PostHog (D115, 2026-11-21)", () => {
  /** What posthog-cli 0.19.0 `sourcemap process` puts at the top of each chunk (its event release mode). */
  const SNIPPET =
    '!function(){try{var e="undefined"!=typeof window?window:"undefined"!=typeof global?global:"undefined"!=typeof globalThis?globalThis:"undefined"!=typeof self?self:{};e._posthogReleaseId=e._posthogReleaseId||"rel-1";var n=(new e.Error).stack;n&&(e._posthogChunkIds=e._posthogChunkIds||{},e._posthogChunkIds[n]="0193c2f0-chunk-a")}catch(e){}}();';
  let dir = "";
  afterEach(() => {
    delete (globalThis as { _posthogChunkIds?: unknown })._posthogChunkIds;
    delete (globalThis as { _posthogReleaseId?: unknown })._posthogReleaseId;
    rmSync(dir, { recursive: true, force: true });
  });

  it("a frame in a chunk the build injected carries that chunk's id; other frames carry none", () => {
    // Node names a loaded file by its real path (on macOS the temp folder is a link into /private).
    dir = realpathSync(mkdtempSync(join(tmpdir(), "chunk-")));
    const chunk = join(dir, "lib_squads-read_ts_1a5._.js");
    writeFileSync(
      chunk,
      `${SNIPPET}module.exports={read(){return [].x.map(String)}};\n//# chunkId=0193c2f0-chunk-a\n`,
    );
    const { read } = createRequire(import.meta.url)(chunk) as { read: () => unknown };
    let thrown: unknown;
    try {
      read();
    } catch (error) {
      thrown = error;
    }
    const frames = stackFrames((thrown as Error).stack ?? "") as Record<string, unknown>[];
    const own = frames.filter((f) => f.filename === chunk);
    expect(own).toHaveLength(1);
    expect(own[0]).toMatchObject({ function: "read", chunk_id: "0193c2f0-chunk-a" });
    const others = frames.filter((f) => f.filename !== chunk);
    expect(others.length).toBeGreaterThan(0);
    for (const frame of others) expect(frame).not.toHaveProperty("chunk_id");
  });

  it("keep a place only for a frame in a chunk the map names: a message's frame-shaped line keeps none (issue 979)", () => {
    // A message changed after its stack was read leaves its old lines in the stack, frame-shaped.
    const stack =
      "at /var/task/.next/server/app/Bramble Oak.js:1:1\nat /var/task/.next/server/Bramble.js:2:2";
    const sent = wireProperties({
      event: "$exception",
      properties: {
        name: "Error",
        kind: "render",
        route: "/",
        message: "unknown error",
        stack,
        handled: false,
      },
    });
    expect(JSON.stringify(sent)).not.toContain("Bramble");
    expect(sent).toMatchObject({ error_source: "other" });
  });
});
