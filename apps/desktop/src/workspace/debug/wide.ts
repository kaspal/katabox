// The wide view of Visualize (D8): shared by the page that shows it and the tab that offers
// it. The workspace stays mounted behind it, so leaving it finds everything as it was.
import { createContext } from "react";

export const WIDE_KEYS = "Ctrl+Shift+E";
/** Below this there is no room for code and drawing side by side; "Open larger" covers that. */
export const WIDE_QUERY = "(min-width: 1000px)";

export type Wide = {
  /** The window is wide enough and the session runs the reader's own code. */
  offered: boolean;
  on: boolean;
  toggle: () => void;
  /** This is the wide view itself, not what is behind it. */
  inside?: boolean;
};
export const WideContext = createContext<Wide>({ offered: false, on: false, toggle: () => {} });
