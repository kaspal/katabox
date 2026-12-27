// Where the map's own controls lie, so that the places keep clear of them (ADR 0052).
import type { Viewport } from "@katabox/stage/canvas";

/** From this width the ways to colour the map stand at its left; below, over it. */
export const WIDE = 820;
/** Room for the number and the ways to colour it: at the left, or on top. */
const LEFT = 214, HEAD = 140, BAR = 88;
/** The Iso / 2D switch at the top right: no place stands under it. */
const SWITCH = 100;

export function boxOfPane(w: number, h: number): { wide: boolean; view: Viewport & { corner: number } } {
  const wide = w >= WIDE;
  return { wide, view: { w, h, pad: wide ? [34, 26, BAR, LEFT] : [HEAD, 14, BAR, 14], corner: wide ? SWITCH : 0 } };
}
/** The sizes the map gets in the app, from the smallest window to a very wide one. */
export const PANES: readonly (readonly [number, number])[] = [[820, 560], [860, 460], [700, 520], [600, 560], [1008, 632], [1200, 640], [1330, 700], [1000, 560]];
