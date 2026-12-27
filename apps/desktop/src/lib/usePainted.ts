import { useEffect, useState } from "react";

/** False until the page around it is on screen and the browser has a moment: what is only
 * drawn (a canvas) waits for the words and the editor. Its room is kept, so nothing moves. */
export function usePainted(): boolean {
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    const show = () => setPainted(true);
    if (typeof requestIdleCallback !== "function") {
      const timer = window.setTimeout(show, 0);
      return () => window.clearTimeout(timer);
    }
    let idle = 0;
    // After the first frames: the editor measures itself in them.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        idle = requestIdleCallback(show, { timeout: 300 });
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelIdleCallback(idle);
    };
  }, []);
  return painted;
}
