// The "New graphics" switch of the proof (ADR 0049): development builds only, for topics
// that have poses. `import.meta.env.DEV` is a constant, so a production
// build drops everything behind it.
import { useState, useSyncExternalStore } from "react";
import type { ThemeName } from "@katabox/stage/canvas";
import type { SceneKind, TracerDef } from "../engine/types";

export const NEW_GRAPHICS_KEY = "katabox.dev.new_graphics";
const KINDS: readonly SceneKind[] = ["bars", "tree", "grid", "array", "merge", "buckets", "monostack", "slots", "list", "hash", "bits-array", "bits", "growth", "hanoi"];

/** The canvas stage's theme for the app's theme and contrast. */
export function useCanvasTheme(): ThemeName {
  return useSyncExternalStore(
    (cb) => {
      if (typeof MutationObserver === "undefined") return () => {};
      const mo = new MutationObserver(cb);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
      return () => mo.disconnect();
    },
    () => {
      const root = document.documentElement;
      if (root.classList.contains("hc")) return root.classList.contains("dark") ? "ink-hc" : "paper-hc";
      return root.dataset.theme === "ink" || root.dataset.theme === "blueprint" ? root.dataset.theme : "paper";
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
  const [on, set] = useState(readOn);
  const offered = import.meta.env.DEV && KINDS.includes(def.scene);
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
