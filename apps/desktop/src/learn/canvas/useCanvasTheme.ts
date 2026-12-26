import { useSyncExternalStore } from "react";
import type { ThemeName } from "@katabox/stage/canvas";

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
