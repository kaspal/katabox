// Code and picture (D8, ADR 0052): the layout where the drawings have the full height. Shared
// by the page that has the layouts and the Visualize tab that offers this one.
import { createContext } from "react";

export const WIDE_KEYS = "Ctrl+Shift+E";

export type Wide = {
  /** This layout is in use. */
  on: boolean;
  toggle: () => void;
};
export const WideContext = createContext<Wide>({ on: false, toggle: () => {} });
