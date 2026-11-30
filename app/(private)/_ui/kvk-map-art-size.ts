// The sizes of the KvK map's drawing (KvkMapArt.tsx), in plot units (the plot is 100 wide and high). Every
// mark keeps its size at every zoom. The layout (kvk-map-view.ts) reads only these numbers: a new drawing
// that changes a size changes it here, and labels and their rules follow.

/** Glyph sizes: a house, the ring of a shield or a group, the castle. */
export const HOUSE = 5.6;
export const RING = 11.2;
export const CASTLE = 24;

/** How far a mark goes from its point. */
export interface Extent {
  /** To the edge of what reads as the mark: a label must be nearer this than any other mark. */
  body: number;
  /** To the end of everything drawn with it: all of it must be inside the plot for a label. */
  reach: number;
}

export const EXTENT = {
  /** `reach` holds the kills mark at the house's corner. */
  house: { body: HOUSE / 2, reach: 4.8 },
  shield: { body: RING / 2, reach: 5.8 },
  group: { body: RING / 2, reach: 6 },
  cluster: { body: 3.2, reach: 3.5 },
} satisfies Record<string, Extent>;

/** The selection rings' radii round any mark, and the radius they end at. */
export const SELECTED = { rings: [RING / 2 + 1, RING / 2 + 2.2], reach: 8.2 } as const;
