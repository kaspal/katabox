// Media queries in code, for what CSS alone cannot do (a tooltip only where words are hidden).
import { useSyncExternalStore } from "react";

/** The side menu shows icons only (index.css, `narrow`). */
export const MENU_ICONS = "(max-width: 1119px)";

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const q = window.matchMedia?.(query);
      q?.addEventListener?.("change", changed);
      return () => q?.removeEventListener?.("change", changed);
    },
    () => window.matchMedia?.(query)?.matches ?? false,
  );
}
