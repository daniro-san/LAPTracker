"use client";

// What an open page keeps while it updates itself (issue 931; PR 945, UX review item 3). `KeepPlace` holds the
// row the person reads at its height on the screen. `LivePlaces` leaves the live sections where the page
// opened with them.
import { Component, createContext, useContext, useState, type ReactNode } from "react";

interface Spot {
  element: Element;
  top: number;
}

/** How far apart the points are where the page looks for what is being read. */
const STEP_PX = 24;
/** Where someone reads, as a part of the screen's height: under the header, not its first visible row. A new
 * reading can reorder a ranking, so holding another row would move this one. */
const READING_LINE = 0.2;

/** Not part of what scrolls: it stays in place by itself. */
function pinned(element: Element): boolean {
  for (let e: Element | null = element; e; e = e.parentElement)
    if (/^(sticky|fixed)$/.test(getComputedStyle(e).position)) return true;
  return false;
}

/** What is on the screen, best first: the focused field while it is visible (someone types there), then from
 * the reading line outwards. Several, because an update can remove the first ones. None at the top of the page. */
function spotsOnScreen(): Spot[] {
  const main = document.getElementById("main");
  if (!main || window.scrollY <= 0) return [];
  const found = new Set<Element>();
  const focused = document.activeElement;
  if (focused && main.contains(focused)) {
    const { top, bottom } = focused.getBoundingClientRect();
    if (bottom > 0 && top < window.innerHeight) found.add(focused);
  }
  const box = main.getBoundingClientRect();
  const x = box.left + Math.min(box.width / 2, 120);
  const line = window.innerHeight * READING_LINE;
  const heights = [];
  for (let y = line % STEP_PX; y < window.innerHeight; y += STEP_PX) heights.push(y);
  for (const y of heights.sort((a, b) => Math.abs(a - line) - Math.abs(b - line))) {
    const element = document.elementFromPoint(x, y);
    if (element && element !== main && main.contains(element)) found.add(element);
  }
  return [...found]
    .filter((element) => !pinned(element))
    .map((element) => ({ element, top: element.getBoundingClientRect().top }));
}

const page = () => window.location.pathname + window.location.search;

/**
 * Holds the reader's place across an update of the same page. The place is read in the commit, right before
 * the page changes, and put back before the browser draws it. So what someone scrolled while the update was
 * on its way is in it, and nobody is moved from where they are. The browser's own scroll anchoring is off for
 * those frames: it does not hold in every case (WebKit), and both together would move the page twice. A
 * navigation (another path or query, Back too) is left to the router. `version` differs in each server render.
 */
export class KeepPlace extends Component<{ version: number }> {
  private page = "";

  override componentDidMount() {
    this.page = page();
  }

  override getSnapshotBeforeUpdate(was: { version: number }): Spot[] | null {
    if (was.version === this.props.version) return null;
    const spots = spotsOnScreen();
    document.documentElement.style.overflowAnchor = "none";
    return spots;
  }

  override componentDidUpdate(_was: unknown, _state: unknown, spots: Spot[] | null) {
    if (!spots) return;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => document.documentElement.style.removeProperty("overflow-anchor")),
    );
    const same = this.page === page();
    this.page = page();
    const spot = same && spots.find((s) => s.element.isConnected);
    if (!spot) return;
    const moved = spot.element.getBoundingClientRect().top - spot.top;
    if (moved !== 0) window.scrollBy({ top: moved, behavior: "instant" });
  }

  override render() {
    return null;
  }
}

const Places = createContext<{ above: boolean; sections: ReactNode }>({
  above: false,
  sections: null,
});

/** Where the live sections go: the `LiveSlot` "above" on a page that opened while the event was live, else the
 * one "below". They do not change places when the End arrives, so their details stay open; a reload puts them
 * below. The sections are passed once, so the server renders them once. */
export function LivePlaces({
  live,
  sections,
  children,
}: {
  live: boolean;
  sections: ReactNode;
  children: ReactNode;
}) {
  const [above] = useState(live);
  return <Places.Provider value={{ above, sections }}>{children}</Places.Provider>;
}

/** One of the two places `LivePlaces` puts the live sections. */
export function LiveSlot({ at }: { at: "above" | "below" }) {
  const { above, sections } = useContext(Places);
  return above === (at === "above") ? sections : null;
}
