// Upstream images served from our own origin (docs/decisions/D22), so the page CSP keeps img-src 'self'.
// Never an open proxy: the upstream URL is built from a preset id or read from our own table,
// and only these two hosts are fetched.
import { BADGE_CACHE, BADGE_IDS } from "./badges";
import { NO_PHOTO_PATHS } from "./brand/components/Placeholders";
import { tokenColor } from "./brand/palette";
import { photoUrl, USER_AGENT } from "./sources/shared";

const TIMEOUT_MS = 5_000;
/** Badges are ~33 KB; well under Vercel's 4.5 MB response limit. */
const MAX_BYTES = 1024 * 1024;
/** Raster only: an SVG served from our origin could carry script. */
const TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"]);

/** A frame id names one picture for good, like a badge id (D65). */
export const FRAME_CACHE = BADGE_CACHE;
export const AVATAR_CACHE = "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800";

/**
 * The badge file for a preset id, on the tracker site's origin (LAP_SITE_BASE_URL); null outside
 * 101–110. Confirmed 2026-11-04 with one plain GET: 300×300 PNGs, about 33 KB. Fetched by the build
 * (scripts/badges.ts), whose files pages and previews get (lib/badges.ts); by /img/badge/[id] for an id the
 * build has no file for; and by /img/desk/[slug] for a desk's icon.
 */
export function badgeSource(id: number, siteBaseUrl: string): string | null {
  if (!Number.isInteger(id) || id < BADGE_IDS.min || id > BADGE_IDS.max) return null;
  return `${new URL(siteBaseUrl).origin}/static/alliance/badge_${id}.png`;
}

/**
 * An avatar frame's file on the tracker site's origin (D65), for any positive id: frames come and go with
 * the game, so there is no fixed list. Checked 2026-11-14 with one plain GET for each of the six ids seen
 * (5001, 5007–5010, 5026): 190 × 190 PNGs with alpha, 5–24 KB, the photo's hole the middle 120 × 120.
 */
export function frameSource(id: number, siteBaseUrl: string): string | null {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  return `${new URL(siteBaseUrl).origin}/static/frames/frame_${id}.png`;
}

/** The stored photo URL, re-checked at serve time (rows may predate the adapter check). */
export const avatarSource = (stored: string | null): string | null => photoUrl(stored);

/** 404 with no body: every failure looks the same from outside. */
export const notFoundImage = (): Response =>
  new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=300" } });

/**
 * The drawn no-photo placeholder as a picture, 200 (issue 473): a player with no photo, or one that cannot
 * be fetched, gets the drawing the pages draw instead of a 404 the browser reports as an error. Our own
 * fixed SVG, never upstream content; ink at 45 % in the system's light or dark. Kept 5 minutes, like a
 * failure was, so a photo that appears later shows soon.
 */
export function placeholderAvatar(): Response {
  const paths = NO_PHOTO_PATHS.map(
    (p) => `<path d="${p.d}"${p.evenodd ? ' fill-rule="evenodd"' : ""}/>`,
  ).join("");
  const style = `svg{color:${tokenColor("ink")}}@media (prefers-color-scheme:dark){svg{color:${tokenColor("ink", "dark")}}}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="112" height="112" fill="currentColor" fill-opacity="0.45"><style>${style}</style>${paths}</svg>`;
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=300" },
  });
}

export type Image = { body: Uint8Array<ArrayBuffer>; type: string };
/** Why a fetch failed: the HTTP status, or the error's class name. Never the URL or a message. */
export type ImageFailure = { http_status: number } | { error: string };

/** One warn line for a failed upstream fetch (issue 126); a missing photo or bad id is not one. */
export const logImageFailure = (route: string, id: string, failure: ImageFailure) =>
  console.warn("image.fetch_failed", { route, id, ...failure });

/** Fetch an image with a timeout, no redirects, a size cap and a raster type; the reason on any failure. */
export async function fetchImage(
  url: string,
  doFetch: typeof fetch,
): Promise<Image | ImageFailure> {
  try {
    const response = await doFetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "image/*" },
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const type = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
    if (!response.ok || !acceptable(response, type)) {
      await response.body?.cancel();
      return response.ok ? UNUSABLE : { http_status: response.status };
    }
    const body = await readCapped(response.body as ReadableStream<Uint8Array>);
    return body ? { body, type } : UNUSABLE;
  } catch (error) {
    return { error: className(error) };
  }
}

const acceptable = (response: Response, type: string) =>
  TYPES.has(type) &&
  Number(response.headers.get("content-length") ?? 0) <= MAX_BYTES &&
  !!response.body;
const UNUSABLE: ImageFailure = { error: "UnusableImage" };
const className = (error: unknown) =>
  error instanceof Error ? error.constructor.name : typeof error;

/** The whole stream, or null once it passes MAX_BYTES (a missing or false content-length). */
async function readCapped(
  stream: ReadableStream<Uint8Array>,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  const body = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    body.set(c, at);
    at += c.byteLength;
  }
  return body;
}

export const imageResponse = (
  image: { body: Uint8Array<ArrayBuffer>; type: string },
  cache: string,
) => new Response(image.body, { headers: { "Content-Type": image.type, "Cache-Control": cache } });
