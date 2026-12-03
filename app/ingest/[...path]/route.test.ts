// D182: the /ingest proxy is the most called function. On a cold instance it loads none of the database's code.
import { describe, expect, it, vi } from "vitest";

const loaded = vi.hoisted(() => new Set<string>());
vi.mock("@/lib/auth", async (original) => (loaded.add("auth"), original()));
vi.mock("@/lib/schema", async (original) => (loaded.add("schema"), original()));
vi.mock("@/lib/app-context", async (original) => (loaded.add("app-context"), original()));

const { GET } = await import("./route");

describe("/ingest on a cold instance (D182)", () => {
  it("answers without loading auth, the app context or the schema", async () => {
    const res = await GET(new Request("https://laptracker.test/ingest/nope"));
    expect(res.status).toBe(404);
    expect([...loaded]).toEqual([]);
  });
});
