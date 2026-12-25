// How many canvas pixels to draw per CSS pixel. The stage's own choice is 2, which is too
// much for the browser on a very large pane: there, frames came late (ADR 0049).

/** More pixels than this and frames come late. A pane of 1759 × 1069 at 2 has 7.5 million. */
export const MAX_PIXELS = 4_500_000;

/** Undefined where 2 fits: the stage then chooses, and lowers its quality by itself when the
 * computer is slow. On a larger pane: a whole number of canvas pixels per screen pixel, so
 * text stays sharp, or as many as the limit allows. */
export function scaleFor(width: number, height: number, ratio: number): number | undefined {
  const area = width * height;
  if (area * 4 <= MAX_PIXELS) return undefined;
  for (let n = Math.max(1, Math.floor(2 / ratio)); n >= 1; n--)
    if (area * (n * ratio) ** 2 <= MAX_PIXELS) return n * ratio;
  return Math.sqrt(MAX_PIXELS / area);
}
