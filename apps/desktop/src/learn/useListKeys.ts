// Arrow keys in a list of buttons that may stand in several columns: the focused one is the
// chosen one. The columns are read from the page, so they follow the window.
import { useCallback, useRef } from "react";

export function useListKeys<T extends HTMLElement>(count: number, at: number, onMove: (to: number) => void, onOpen: () => void) {
  const list = useRef<T>(null);
  const items = () => [...(list.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])];
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !(e.target as Element).closest("[data-row]")) return;
      if (e.key === "Enter") {
        e.preventDefault();
        return onOpen();
      }
      const rows = items();
      // How many stand side by side; when all of them do, up and down go one by one too.
      const by = Math.max(1, rows.findIndex((r) => r.offsetTop !== rows[0]!.offsetTop));
      const page = by * 5;
      const to = { ArrowDown: at + by, ArrowUp: at - by, ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: count - 1, PageDown: at + page, PageUp: at - page }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      const next = Math.min(count - 1, Math.max(0, (e.key === "ArrowUp" && to < 0) || (e.key === "ArrowDown" && to > count - 1) ? at : to));
      onMove(next);
      const row = rows[next];
      row?.focus({ preventScroll: true });
      row?.scrollIntoView?.({ block: "nearest" });
    },
    [at, count, onMove, onOpen],
  );
  return { ref: list, onKeyDown };
}
