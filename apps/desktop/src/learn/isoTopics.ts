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
  // Recursion (F3): the 2D call tree beside an Iso tower of frames.
  "recursion-call-stack",
  // Node-link scenes (F1): the 2D layout on the floor, straight edges, values on posts,
  // notes under nodes and the helper row in front. Off: lru-cache (its hash table panel),
  // floyd-warshall and graph-representations (matrix and adjacency panels stay 2D),
  // tree-traversals (its 30-cell output row dwarfs the tree).
  // heap
  "binary-heap",
  "heap-sort",
  // list
  "doubly-linked-list",
  "floyd-cycle",
  "reverse-list",
  "singly-linked-list",
  // tree
  "aho-corasick",
  "avl-rotations",
  "b-tree-insert",
  "bst-operations",
  "fenwick-tree",
  "huffman-coding",
  "lazy-propagation",
  "lca-binary-lifting",
  "level-order",
  "red-black-insert",
  "segment-tree",
  "tree-diameter",
  "trie",
  "union-find",
  // graph
  "bellman-ford",
  "bfs",
  "bipartite-check",
  "bridges-articulation",
  "connected-components",
  "cycle-detection",
  "dfs",
  "dijkstra",
  "eulerian-path",
  "kruskal",
  "max-flow",
  "prim",
  "scc",
  "topological-sort",
  "zero-one-bfs",
  // Grids and boards (F2): low walls, labels on posts, the path as a raised ribbon.
  "grid-bfs",
  "grid-dijkstra",
  "a-star",
  "greedy-best-first",
  "maze-generation",
  "n-queens",
  "word-search",
]);

export const hasIso = (id: TopicId | string): boolean => ISO_TOPICS.has(id);
