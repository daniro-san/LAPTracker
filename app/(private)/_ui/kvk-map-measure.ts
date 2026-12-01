// How wide a map tag's line is (issues 928, 1088): measured once per line and text size with the tag's own
// font, for the name tags and the chosen member's place tags alike.
/** A name tag's padding and ring, in pixels: px-1 each side and the 1 px line. */
export const TAG_PAD = 10;
const widths = new Map<string, number>();
let pen: CanvasRenderingContext2D | null | undefined;

/** The page's text size against the normal 16 px: tags, at text-xs, grow with it (200 % text is 2). */
export const textScale = () =>
  typeof document === "undefined"
    ? 1
    : parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;

/** A line's width in its tag, measured once per line and text size with the tag's own font (canvas
 * `measureText`), so a tag is as wide as its text and never shows "…" where there is room. Without a canvas
 * (a test, the server), null: the room's letter estimate stands. */
export function measured(line: string, text: number): number | null {
  const key = `${text} ${line}`;
  const known = widths.get(key);
  if (known !== undefined) return known;
  if (pen === undefined)
    pen =
      typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (!pen) return null;
  pen.font = `600 ${12 * text}px ${getComputedStyle(document.body).fontFamily}`;
  const w = Math.ceil(pen.measureText(line).width) + TAG_PAD * text;
  // Kept only once the page's fonts are in: a fallback font's width would stay wrong.
  if (document.fonts.status === "loaded") widths.set(key, w);
  return w;
}
