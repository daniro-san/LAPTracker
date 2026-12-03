// Pictures served at the size the pages draw them (07c S11): photos and heroes arrive larger than they are
// shown. `next/og` (already part of Next, no new dependency) redraws the image into a square PNG at twice the
// largest drawn size. PNG and JPEG only (what its renderer decodes); anything else, a failure, or a result no
// smaller than the original is served as fetched. `next/og` is imported on the first redraw, not with the
// route: its renderer is the costliest part of a cold start, and a route that serves a kept picture
// (lib/image-cache.ts) never needs it.
import { imageResponse, type Image } from "@/lib/images";

const DRAWABLE = new Set(["image/png", "image/jpeg"]);

/** The picture redrawn as a `px` square PNG; null when it is served as fetched (see above). */
export async function resizedImage(
  image: Image,
  px: number,
  fit: "contain" | "cover",
): Promise<Image | null> {
  if (!DRAWABLE.has(image.type)) return null;
  try {
    const { ImageResponse } = await import("next/og");
    const src = `data:${image.type};base64,${Buffer.from(image.body).toString("base64")}`;
    const drawn = new ImageResponse(
      <img src={src} width={px} height={px} style={{ objectFit: fit }} alt="" />,
      { width: px, height: px },
    );
    // Read it here, so a picture the renderer cannot decode falls back instead of failing mid-stream.
    const body = new Uint8Array(await drawn.arrayBuffer());
    // A small JPEG photo can grow as a PNG: then the original is the lighter file.
    if (body.byteLength >= image.body.byteLength) return null;
    return { body, type: "image/png" };
  } catch {
    return null;
  }
}

export async function resizedResponse(
  image: Image,
  px: number,
  fit: "contain" | "cover",
  cache: string,
): Promise<Response | null> {
  const drawn = await resizedImage(image, px, fit);
  return drawn && imageResponse(drawn, cache);
}
