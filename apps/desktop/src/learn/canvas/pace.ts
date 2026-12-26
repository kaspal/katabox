// How fast moves run at each playback speed. A move must end before the next step starts
// (`DELAY_MS`): the longest swap takes 920 ms, so 1022, 736, 383 and 184 ms here. Tested in
// canvas/pace.test.ts.
import type { Speed } from "../engine/usePlayer";

export const PACE: Record<Speed, number> = { 0.5: 0.9, 1: 1.25, 2: 2.4, 4: 5 };

/** The same for a guided lesson, whose pictures stay `every` ms: calm, unless a move would
 * not end in time. */
export const lessonPace = (every: number) => Math.max(1, 960 / every);
