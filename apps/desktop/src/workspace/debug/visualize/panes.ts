// How large the drawings are in each place they appear: the largest scale (pixels per unit)
// and the least and most height of one variable's drawing.
export const PANES = {
  /** The Visualize tab in the bottom panel, and Side by side. */
  panel: { kmax: 46, least: 96, most: 288 },
  /** "Open larger". */
  large: { kmax: 72, least: 140, most: 560 },
  /** The wide view: code left, drawing right. */
  wide: { kmax: 78, least: 140, most: 720 },
} as const;
export type Pane = keyof typeof PANES;
