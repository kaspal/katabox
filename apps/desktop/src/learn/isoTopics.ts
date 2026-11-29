// Iso is opt-in per topic (ADR 0042, K-D4): the topics whose Iso view was reviewed side by
// side with 2D. content.db and its schema do not change. A topic missing here shows 2D only
// (no switch). Tables, text and geometry stay 2D (K-D5).
import type { TopicId } from "./engine/types";

export const ISO_TOPICS: ReadonlySet<string> = new Set<string>([
  // Bars
  "bubble-sort",
  "selection-sort",
  "quick-sort",
  // Array rows
  "linear-search",
  "binary-search",
  "exponential-search",
  "lower-upper-bound",
  "binary-search-answer",
  "two-pointers",
  "insertion-sort",
  "shell-sort",
  "quickselect",
  "quick-sort-3way",
  "merge-sort",
  // Hanoi
  "towers-of-hanoi",
  // Grids and boards have an Iso builder but stay off until reviewed: raised walls hide
  // the cell labels and the path behind them (K3 side-by-side review).
]);

export const hasIso = (id: TopicId | string): boolean => ISO_TOPICS.has(id);
