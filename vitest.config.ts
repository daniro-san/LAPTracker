import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL("./", import.meta.url));
// forceRerunTriggers are matched against absolute paths: a repo-root path, glob characters escaped.
const atRoot = (glob: string) => root.replace(/[\\[\](){}*?!+@]/g, "\\$&") + glob;

export default defineConfig({
  resolve: { alias: { "@": root } },
  test: {
    environment: "node",
    globalSetup: ["./vitest.global-setup.ts"],
    // PGlite open+migrate in beforeAll (D19): slowest 69.8 s across four parallel `pnpm test`
    // runs on a 10-core Mac at load average 66 (2026-11-05, #124); about 2x that.
    hookTimeout: 140_000,
    // Slowest test body (a route test on PGlite): 4.8 s across 3,280 bodies in three rounds of
    // parallel `pnpm test` at load average 28-67 (2026-11-05, #124); about 2x that.
    testTimeout: 10_000,
    // At most 4 workers (issue 1236). Vitest's default, cores - 1, is 9 on the 10-core Mac (4 performance
    // cores), and agents run several suites at once. Full suite, 2026-12-04: 9 workers 159 s, 4 workers 137 s;
    // two runs at once, 272 s and slowest test 42 s at 9 workers, 233 s and 12.6 s at 4. A 4-vCPU CI runner
    // keeps its 3. VITEST_MAX_WORKERS overrides it.
    maxWorkers: Math.min(4, Math.max(availableParallelism() - 1, 1)),
    include: ["**/*.test.ts"],
    // .claude/worktrees: agent worktrees inside the main checkout have their own tests and node_modules.
    exclude: ["node_modules/**", ".next/**", ".claude/worktrees/**"],
    // `--changed` (pnpm check:fast) runs every test when one of these changed: tests read them from disk or
    // share them, so the import graph does not see them.
    forceRerunTriggers: [
      "**/package.json",
      "**/vitest.config.*",
      atRoot("vitest.global-setup.ts"),
      atRoot("pnpm-lock.yaml"),
      atRoot("drizzle/**"),
      atRoot("fixtures/**"),
      atRoot("docs/analytics/tracking-plan.md"),
      atRoot("lib/i18n/glossary/*.md"),
      atRoot("lib/screenshot/tessdata/**"),
    ],
  },
});
