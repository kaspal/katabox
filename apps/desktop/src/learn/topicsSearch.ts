// What the addresses of the Learn pages hold (ADR 0052). Small: the router loads it.
export const TOPIC_FILTERS = ["all", "new", "rusty", "problems"] as const;
export type TopicFilter = (typeof TOPIC_FILTERS)[number];
/** The address of All topics: one group (a subject, a path or the reading sets), or a search. */
export type TopicsSearch = { subject?: string; path?: string; read?: boolean; q?: string; show?: Exclude<TopicFilter, "all">; topic?: string };
export function parseTopicsSearch(s: Record<string, unknown>): TopicsSearch {
  const id = (v: unknown) => (typeof v === "string" && /^[a-z0-9-]+$/.test(v) ? v : undefined);
  return {
    subject: id(s.subject),
    path: id(s.path),
    read: s.read === true || s.read === "true" ? true : undefined,
    q: s.q !== undefined && String(s.q).trim() !== "" ? String(s.q).slice(0, 100) : undefined,
    show: s.show === "new" || s.show === "rusty" || s.show === "problems" ? s.show : undefined,
    topic: id(s.topic),
  };
}

/** The tabs of the lesson page. */
export type TopicTab = "lesson" | "theory" | "code" | "practice";
