// One preset badge (D22) fetched from the tracker site and redrawn at BADGE_PX: the route's answer for an id the
// build has no file for, and the file scripts/badges.ts writes at build time (D182). One pipeline for both.
import { BADGE_PX } from "@/lib/badges";
import { badgeSource, fetchImage, type Image, type ImageFailure } from "@/lib/images";

import { resizedImage } from "./resize";

/** The badge as served; the failure, for the log line; null for an id outside the presets. */
export async function drawBadge(
  id: number,
  siteBaseUrl: string,
  doFetch: typeof fetch,
): Promise<Image | ImageFailure | null> {
  const source = badgeSource(id, siteBaseUrl);
  if (!source) return null;
  const image = await fetchImage(source, doFetch);
  if (!("body" in image)) return image;
  return (await resizedImage(image, BADGE_PX, "contain")) ?? image;
}
