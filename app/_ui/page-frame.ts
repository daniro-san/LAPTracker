// The public pages' frame width (D122): 960 px until a page is laid out for the wider widths, then 1200 px
// (`--page-max`) with the ledger spread from 1024 (issue 905). The header, the navigation, `<main>` and the
// footer of one page take the same width, so their edges line up, as AppShell's `legacyWidth` does on the desk.
// `frame-wide` marks a wide page for the bars the root layouts draw above and below it (`barWidth`).
export const frameWidth = (wide = false) =>
  wide ? "frame-wide max-w-(--page-max)" : "max-w-[960px]";

/** The upstream banner's and the cookie bar's width: the layouts that draw them do not know the page, so they
 * take its frame's width from `--frame-max`, 960 px unless the page has a wide frame (globals.css). */
export const barWidth = "max-w-(--frame-max)";

/** A public page's `<main>` classes. */
export const pageMain = (wide = false) =>
  `scroll-mt-header mx-auto ${frameWidth(wide)} px-4 py-4 sm:px-6`;
