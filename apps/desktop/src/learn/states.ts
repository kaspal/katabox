// Where the user stands with every topic (ADR 0052): one query (`learn_states`) for the
// subject cards, the topic lists, the lesson's list and the map.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { TopicProgress, TopicState } from "@/bindings";
import { api } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { useHomePath } from "@/practice/home/path";
import { useViewed } from "./engine/progress";

export type States = ReadonlyMap<string, TopicState>;
const NONE: States = new Map();

export function useTopicStates() {
  const { lang } = usePrefs();
  const { viewed } = useViewed();
  const { progress, isPending } = useHomePath();
  const next = progress?.steps[progress.current]?.topic.id ?? null;
  const query = useQuery({
    // A topic watched just now, or a new next step, asks again; a solve does through `problems`.
    queryKey: ["learn_states", lang, viewed, next],
    queryFn: () => api.learnStates(next, lang),
    enabled: !isPending,
    staleTime: 0,
    placeholderData: (previous) => previous,
  });
  const states = useMemo(() => (query.data ? new Map(query.data.map((s) => [s.topic, s])) : NONE), [query.data]);
  return { states, error: query.error, refetch: query.refetch };
}

/** The state a list shows. `next` there is the first topic of that list not watched yet, so
 * the path's own next topic only counts as watched or not. */
export function shownState(s: TopicState | undefined, next: boolean): TopicProgress {
  if (next) return "next";
  if (!s) return "to_come";
  return s.state === "next" ? (s.order === null ? "to_come" : "watched") : s.state;
}

export const isWatched = (states: States, topic: string) => (states.get(topic)?.order ?? null) !== null;
export const watchedOf = (states: States, topics: readonly string[]) => topics.filter((id) => isWatched(states, id)).length;
