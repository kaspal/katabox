// The map's data (ADR 0052): the catalogue with each topic's state (`learn_states`), three
// ways to colour it, how it looked after the first n topics, and what was gained since the
// last visit (`progress.map_seen`, never exported).
import { useEffect, useMemo, useRef, useState } from "react";
import type { JsonValue, LearnSubject, LearnTopicSummary, TopicProgress } from "@/bindings";
import { useReducedMotion } from "@/learn/engine/media";
import { useTopicStates, type States } from "@/learn/states";
import { useLearnCatalog } from "@/lib/queries";
import { useSetting } from "@/lib/settings";
import { useHomePath } from "@/practice/home/path";
import type { Building, Place } from "./world";

export type Lens = "know" | "rusty" | "path";
export const LENSES: readonly Lens[] = ["know", "rusty", "path"];

type Seen = Partial<Record<string, TopicProgress>>;
const LOADING: Seen = {}, NEVER: Seen = {};
const parseSeen = (v: JsonValue | null): Seen => (v && typeof v === "object" && !Array.isArray(v) ? (v as Seen) : NEVER);
/** What counts as better known. */
const RANK: Record<TopicProgress, number> = { to_come: 0, next: 0, watched: 1, rusty: 2, solved: 2 };
export const gainedSince = (seen: Seen, states: States): string[] => [...states.values()].filter((s) => RANK[s.state] > RANK[seen[s.topic] ?? "to_come"]).map((s) => s.topic);
const HOLD_MS = 700;

/** Topics that gained something since the map was last open: they rise once. Undefined until that is known. */
function useRise(states: States): Seen | null | undefined {
  const [seen, save] = useSetting<Seen>("progress.map_seen", LOADING, parseSeen);
  const still = useReducedMotion(), done = useRef(false);
  const [before, setBefore] = useState<Seen | null>();
  const timer = useRef<number>(undefined);
  useEffect(() => {
    if (done.current || seen === LOADING || states.size === 0) return;
    done.current = true;
    const gained = seen === NEVER ? [] : gainedSince(seen, states);
    const now = Object.fromEntries([...states.values()].filter((s) => s.state !== "to_come").map((s) => [s.topic, s.state]));
    if (JSON.stringify(now) !== JSON.stringify(seen)) save(now);
    if (gained.length === 0 || still) return setBefore(null);
    setBefore(Object.fromEntries(gained.map((id) => [id, seen[id] ?? "to_come"])));
    timer.current = window.setTimeout(() => setBefore(null), HOLD_MS);
  }, [seen, states, still, save]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return before;
}

export type MapData = {
  subjects: LearnSubject[];
  states: States;
  /** The topics in the order they were watched. */
  order: LearnTopicSummary[];
  total: number;
  next: LearnTopicSummary | null;
  /** Topics that rise when the page opens, as they were. */
  before: Seen | null;
  onPath: ReadonlySet<string>;
  pending: boolean;
  error: unknown;
  retry: () => void;
};

export function useMap(): MapData {
  const catalog = useLearnCatalog(), { states, error, refetch } = useTopicStates(), home = useHomePath();
  const before = useRise(states);
  const subjects = useMemo(() => (catalog.data ?? []).filter((s) => s.topics.length > 0), [catalog.data]);
  const onPath = useMemo(() => new Set(home.progress?.path.topics ?? []), [home.progress]);
  return useMemo(() => {
    const topics = subjects.flatMap((s) => s.topics), byId = new Map(topics.map((x) => [x.id, x]));
    const order = [...states.values()].filter((s) => s.order !== null).sort((a, b) => a.order! - b.order!).flatMap((s) => byId.get(s.topic) ?? []);
    const next = [...states.values()].find((s) => s.state === "next");
    return {
      subjects, states, order, total: topics.length, next: next ? (byId.get(next.topic) ?? null) : null, before: before ?? null, onPath,
      pending: !catalog.error && !error && (catalog.isPending || states.size === 0 || before === undefined),
      error: catalog.error ?? error,
      retry: () => {
        void catalog.refetch();
        void refetch();
      },
    };
  }, [subjects, states, before, onPath, catalog, error, refetch]);
}

/** The places as the map shows them. `upto`: only the first so many topics watched. */
export function placesOf(map: MapData, { lens, upto, lit }: { lens: Lens; upto: number | null; lit?: string | null }): Place[] {
  const newest = upto ? map.order[upto - 1]?.id : undefined;
  return map.subjects.map((s) => {
    const watched = (id: string) => {
      const at = map.states.get(id)?.order ?? null;
      return at !== null && (upto === null || at < upto);
    };
    const topics = s.topics.map((topic): Building => {
      const now = map.states.get(topic.id)?.state ?? "to_come";
      const state = map.before?.[topic.id] ?? (upto === null || watched(topic.id) ? now : "to_come");
      const shown = lens === "know" || (lens === "rusty" ? state === "rusty" : map.onPath.has(topic.id));
      return { id: topic.id, state, dim: !shown, lit: topic.id === (lit ?? newest) };
    });
    return { id: s.id, name: s.name, count: `${s.topics.filter((x) => watched(x.id)).length}/${s.topics.length}`, topics };
  });
}
