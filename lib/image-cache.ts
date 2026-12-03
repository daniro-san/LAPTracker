// Drawn pictures kept across deployments (D182). Vercel's CDN keys a function's cached answer by deployment, so
// each release sent every player photo back to /img/avatar for an upstream fetch and a redraw. Next's data
// cache (`unstable_cache`) is not keyed by deployment on Vercel, so a picture kept here outlives a release: a
// CDN miss reads it instead of drawing it again. The real one is Next's data cache, like lib/wake-cache.ts;
// tests get an in-memory one (lib/app-context.test-helpers.ts).
import { unstable_cache } from "next/cache";

import type { Image } from "./images";

export interface ImageCache {
  /**
   * `draw`'s picture under `key`, drawn again in the background once `maxAgeS` seconds have passed. A `draw`
   * that throws keeps nothing, so the next request tries again. The key is what Next's cache, its logs and
   * Vercel's dashboard see: a hash, never a photo's URL (D22).
   */
  read(key: string, maxAgeS: number, draw: () => Promise<Image>): Promise<Image>;
}

export const nextImageCache: ImageCache = {
  async read(key, maxAgeS, draw) {
    const kept = unstable_cache(
      async () => {
        const image = await draw();
        return { type: image.type, base64: Buffer.from(image.body).toString("base64") };
      },
      ["img", key],
      { revalidate: maxAgeS },
    );
    const { type, base64 } = await kept();
    return { type, body: new Uint8Array(Buffer.from(base64, "base64")) };
  },
};
