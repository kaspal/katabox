// The "New graphics" switch of the proof (ADR 0049): development builds and KataBox Preview
// only, for topics that have poses, in Paper and Ink. `__NEW_GRAPHICS__` is a constant
// (vite.config.ts), so a production build drops everything behind it.
import { useState, useSyncExternalStore } from "react";
import type { ThemeName } from "@katabox/stage/canvas";
import type { SceneKind, TracerDef } from "../engine/types";

export const NEW_GRAPHICS_KEY = "katabox.dev.new_graphics";
const KINDS: readonly SceneKind[] = ["bars", "tree", "grid"];

/** The canvas stage's theme for the app theme; null where it has none yet (Blueprint and
 * high contrast). */
export function useCanvasTheme(): ThemeName | null {
  return useSyncExternalStore(
    (cb) => {
      if (typeof MutationObserver === "undefined") return () => {};
      const mo = new MutationObserver(cb);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
      return () => mo.disconnect();
    },
    () => {
      const root = document.documentElement;
      if (root.classList.contains("hc") || root.dataset.theme === "blueprint") return null;
      return root.dataset.theme === "ink" ? "ink" : "paper";
    },
  );
}

const readOn = () => {
  try {
    return localStorage.getItem(NEW_GRAPHICS_KEY) !== "off";
  } catch {
    return true;
  }
};

export function useNewGraphics(def: Pick<TracerDef, "scene">): { offered: boolean; on: boolean; setOn: (on: boolean) => void } {
  const theme = useCanvasTheme();
  const [on, set] = useState(readOn);
  const offered = __NEW_GRAPHICS__ && theme !== null && KINDS.includes(def.scene);
  return {
    offered,
    on: offered && on,
    setOn: (next) => {
      set(next);
      try {
        localStorage.setItem(NEW_GRAPHICS_KEY, next ? "on" : "off");
      } catch {
        // Not remembered, that is all.
      }
    },
  };
}
