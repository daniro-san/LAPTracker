// Security headers that don't vary per request (plan §12.3). The nonce-based CSP lives in proxy.ts.
// `env` inlines the footer's live version at build time (D59).
import type { NextConfig } from "next";

import { BADGE_CACHE, badgeRewrite } from "./lib/badges";
import { buildVersion } from "./lib/build-version";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

// Tesseract.js's runtime dependencies and theirs (D74). Its worker thread `require`s them, and tracing
// does not follow a worker thread: v5.8.1 shipped without bmp-js and the thread died at load. Each glob
// goes through the pnpm link the worker resolves the package by, so the trace lists that link and the
// package's files in the store (a glob of the store path alone would leave the link out).
const PNPM = "./node_modules/.pnpm";
export const OCR_RUNTIME = [
  ...[
    "bmp-js",
    "idb-keyval",
    "is-url",
    "node-fetch",
    "opencollective-postinstall",
    "regenerator-runtime",
    "tesseract.js-core",
    "wasm-feature-detect",
    "zlibjs",
  ].map((name) => `${PNPM}/tesseract.js@*/node_modules/${name}/**`),
  `${PNPM}/node-fetch@*/node_modules/whatwg-url/**`,
  `${PNPM}/whatwg-url@*/node_modules/tr46/**`,
  `${PNPM}/whatwg-url@*/node_modules/webidl-conversions/**`,
];

/** The routes that read pictures (D96, D110): the desk's reading, the Discord command and the phone's share. */
export const OCR_ROUTES = ["/api/w/*/shots/read", "/api/discord/interactions", "/w/*/share"];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Without this, `next dev` writes AGENTS.md into the repo (issue 126).
  agentRules: false,
  // PostHog's paths end in a slash (/ingest/e/, D77); proxy.ts keeps the slash redirect for every other path.
  skipTrailingSlashRedirect: true,
  env: { BUILD_VERSION: buildVersion(process.env) },
  // Browser source maps only for PostHog's error tracking (D115): built when the upload key is set, then
  // uploaded and deleted by scripts/sourcemaps.ts, so no map is ever served.
  productionBrowserSourceMaps: Boolean(process.env.POSTHOG_PERSONAL_API_KEY),
  // The OCR (D74, D96): Tesseract.js starts its worker from a file path at run time, so it is not bundled,
  // and the routes that read pictures ship its worker, its runtime (OCR_RUNTIME: the WebAssembly core
  // and the modules the worker requires) and the English data. Keys are route globs without the route
  // group: `*` stands for [slug].
  serverExternalPackages: ["tesseract.js"],
  outputFileTracingIncludes: Object.fromEntries(
    OCR_ROUTES.map((route) => [
      route,
      ["./lib/screenshot/tessdata/**", "./node_modules/tesseract.js/src/**", ...OCR_RUNTIME],
    ]),
  ),
  // The preset badges the build wrote (scripts/badges.ts, lib/badges.ts): their address serves the file, with no
  // function. An id without a file stays on its route.
  async rewrites() {
    const badges = badgeRewrite(process.cwd());
    return badges ? [badges] : [];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Only on the ids rewritten onto a file: the route sets its own, and its 404 must stay 5 minutes, not a year.
      ...[badgeRewrite(process.cwd())].flatMap((badges) =>
        badges
          ? [{ source: badges.source, headers: [{ key: "Cache-Control", value: BADGE_CACHE }] }]
          : [],
      ),
      // D177: the alliance link's page carries its secret in the address, so no Referer ever leaves it, and
      // it is never indexed. Listed after the site's headers, so its Referrer-Policy wins.
      {
        source: "/w/:slug/link",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
