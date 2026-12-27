// The panes of the solve page: one tree for all three layouts, so changing the layout moves the
// editor and the results without making them again. The cursor, the scroll places, the undo
// history, a run and a debug session stay as they are.
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { useTranslation } from "react-i18next";
import type { GroupImperativeHandle } from "react-resizable-panels";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { cn } from "@/lib/utils";
import { RESULTS_BAR, problemShare, type SavedLayouts, type Sizes, type WorkLayout } from "./layouts";

export type PanesHandle = {
  /** Open the panes of this layout again that were dragged to the edge. */
  restore: () => void;
  /** The same for the results only, when something wants to show there. */
  showResults: () => void;
};

const CARD = "h-full min-h-0 min-w-0 overflow-hidden rounded-card border border-card-line bg-card text-card-foreground shadow-card narrow:rounded-xl";
const HALF = { editor: 50, results: 50 };
const hiddenStyle = (gone: boolean) => (gone ? ({ visibility: "hidden" } as const) : undefined);

export function Panes({
  layout,
  saved,
  onSizes,
  problem,
  editor,
  results,
  handle,
}: {
  layout: WorkLayout;
  saved: SavedLayouts;
  /** The reader moved a divider. */
  onSizes: (change: (s: SavedLayouts) => SavedLayouts) => void;
  problem: ReactNode;
  editor: ReactNode;
  /** `folded`: only the bar of tabs is in view. */
  results: (folded: boolean) => ReactNode;
  handle: Ref<PanesHandle>;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null), main = useRef<GroupImperativeHandle | null>(null), work = useRef<GroupImperativeHandle | null>(null);
  const sizes = useRef(saved);
  sizes.current = saved;
  // Dragged to the edge by the reader, in this layout.
  const [edge, setEdge] = useState({ problem: false, results: false });
  const problemGone = layout !== "text" || edge.problem;
  const folded = layout === "code" || edge.results;

  const mainOf = useCallback((own: boolean): Sizes => {
    if (layout !== "text") return { problem: 0, work: 100 };
    const share = problemShare(box.current?.clientWidth ?? 0);
    return (own && sizes.current.text?.main) || { problem: share, work: 100 - share };
  }, [layout]);
  const workOf = useCallback((own: boolean): Sizes => {
    if (layout === "code") return { editor: 100, results: 0 };
    return (own && (layout === "text" ? sizes.current.text?.right : sizes.current.picture)) || HALF;
  }, [layout]);

  // Each layout comes with its own sizes. After the groups know the new direction and limits.
  useLayoutEffect(() => {
    main.current?.setLayout(mainOf(true));
    work.current?.setLayout(workOf(true));
  }, [mainOf, workOf]);

  const restore = () => {
    if (edge.problem) main.current?.setLayout(mainOf(false));
    if (edge.results) work.current?.setLayout(workOf(false));
  };
  useImperativeHandle(handle, () => ({ restore, showResults: () => void (edge.results && work.current?.setLayout(workOf(false))) }));

  // The reader's place in the text: what leaves the view cannot keep the focus, and gets it
  // back when it returns.
  const text = useRef<HTMLDivElement>(null), left = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const at = document.activeElement as HTMLElement | null;
    if (problemGone && at && text.current?.contains(at)) left.current = at;
    if (!problemGone) {
      if (left.current?.isConnected && document.activeElement === document.body) left.current.focus({ preventScroll: true });
      left.current = null;
    }
  }, [problemGone]);
  useEffect(() => {
    if (problemGone && left.current === document.activeElement) left.current?.blur();
  }, [problemGone]);

  return (
    <div ref={box} className="min-h-0 flex-1" data-testid="workspace-panels" data-layout={layout}>
      <ResizablePanelGroup
        orientation="horizontal"
        className="min-h-0 flex-1"
        groupRef={main}
        defaultLayout={mainOf(true)}
        onLayoutChanged={(l, meta) => {
          if (layout === "text" && meta?.isUserInteraction) onSizes((s) => ({ ...s, text: { ...s.text, main: l } }));
        }}
      >
        <ResizablePanel
          id="problem"
          minSize={layout === "text" ? 280 : 0}
          collapsible
          collapsedSize={0}
          disabled={layout !== "text"}
          onResize={(size) => setEdge((e) => (e.problem === (layout === "text" && size.inPixels < 2) ? e : { ...e, problem: !e.problem }))}
        >
          <div ref={text} className="h-full min-h-0" inert={problemGone} style={hiddenStyle(problemGone)} data-pane="problem">
            <section aria-label={t("workspace.problemPane")} className={CARD}>
              {problem}
            </section>
          </div>
        </ResizablePanel>
        <ResizableHandle withHandle className={cn(layout !== "text" && "hidden")} disabled={layout !== "text"} aria-label={t("workspace.layouts.divideProblem")} />
        <ResizablePanel id="work" minSize={320}>
          <ResizablePanelGroup
            orientation={layout === "picture" ? "horizontal" : "vertical"}
            groupRef={work}
            defaultLayout={workOf(true)}
            onLayoutChanged={(l, meta) => {
              if (layout === "code" || !meta?.isUserInteraction) return;
              onSizes((s) => (layout === "text" ? { ...s, text: { ...s.text, right: l } } : { ...s, picture: l }));
            }}
          >
            <ResizablePanel id="editor" minSize={layout === "picture" ? 280 : 120}>
              <section aria-label={t("workspace.editorPane")} className={CARD}>
                {editor}
              </section>
            </ResizablePanel>
            <ResizableHandle withHandle className={cn(layout === "code" && "pointer-events-none [&>*]:invisible")} disabled={layout === "code"} aria-label={t("workspace.layouts.divideResults")} />
            <ResizablePanel
              id="results"
              minSize={layout === "picture" ? 280 : 150}
              collapsible
              collapsedSize={layout === "picture" ? 0 : RESULTS_BAR}
              onResize={(size) => {
                const now = layout === "picture" ? size.inPixels < 2 : layout === "text" && size.inPixels <= RESULTS_BAR + 1;
                setEdge((e) => (e.results === now ? e : { ...e, results: now }));
              }}
            >
              <div className="h-full min-h-0" inert={layout === "picture" && edge.results} style={hiddenStyle(layout === "picture" && edge.results)} data-pane="results">
                <section aria-label={t("workspace.resultsPane")} className={CARD}>
                  {results(folded)}
                </section>
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
