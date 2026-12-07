// The AI tutor's line highlights in the editor (ADR 0045): the suspect lines of "Why is this
// failing?", a nudge's lines, an explanation step's lines. Plain data in, decorations out,
// swapped through the editor's `tutor` compartment like the debugger's.
import type { Extension } from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";
import type { LineRange } from "@/bindings";

const tutorLine = Decoration.line({ class: "cm-tutor-line", attributes: { "data-tutor-line": "true" } });

/** Ranges clamped to the document; empty or inverted ranges are dropped. */
export function clampRanges(ranges: readonly LineRange[], lines: number): LineRange[] {
  return ranges
    .map((r) => ({ from: Math.max(1, r.from), to: Math.min(lines, r.to) }))
    .filter((r) => r.from <= r.to);
}

export function tutorLinesExtension(ranges: readonly LineRange[]): Extension {
  if (ranges.length === 0) return [];
  return [
    EditorView.decorations.of((view) => {
      const marks = [];
      const seen = new Set<number>();
      for (const r of clampRanges(ranges, view.state.doc.lines)) {
        for (let n = r.from; n <= r.to; n++) seen.add(n);
      }
      for (const n of [...seen].sort((a, b) => a - b)) marks.push(tutorLine.range(view.state.doc.line(n).from));
      return Decoration.set(marks);
    }),
    EditorView.theme({
      ".cm-tutor-line": {
        backgroundColor: "color-mix(in srgb, var(--primary) 16%, transparent)",
        boxShadow: "inset 3px 0 0 var(--primary)",
      },
    }),
  ];
}

/** Scrolls the first range into view. */
export function revealLines(view: EditorView | null, ranges: readonly LineRange[]) {
  if (!view || ranges.length === 0) return;
  const [first] = clampRanges(ranges, view.state.doc.lines);
  if (!first) return;
  view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(first.from).from, { y: "center" }) });
}
