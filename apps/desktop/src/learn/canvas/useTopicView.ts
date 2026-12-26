// Which view a topic opens in: the Visualizations setting decides. "2d" and "iso" are the
// default for every topic (the switch still flips it for the visit); "remember" keeps the last
// choice per topic in `practice.visualizations.topics`. Scenes that are drawn from above only
// (`only2d`) ignore it.
import { useEffect, useState } from "react";
import type { JsonValue } from "@/bindings";
import { SETTING_VIZ_TOPICS, useSetting, useVisualizationsPref } from "@/lib/settings";

export type TopicView = "2d" | "iso";
type Remembered = Record<string, TopicView>;

const parseRemembered = (v: JsonValue | null): Remembered | undefined => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const out: Remembered = {};
  for (const [k, x] of Object.entries(v)) if (x === "2d" || x === "iso") out[k] = x;
  return out;
};

export function useTopicView(topic: string): [TopicView, (v: TopicView) => void] {
  const [mode] = useVisualizationsPref();
  const [remembered, setRemembered] = useSetting<Remembered>(SETTING_VIZ_TOPICS, {}, parseRemembered);
  const initial: TopicView = mode === "remember" ? (remembered[topic] ?? "2d") : mode;
  const [view, setView] = useState<TopicView>(initial);
  // A new topic, a changed setting or a remembered value arriving from user.db.
  useEffect(() => setView(initial), [initial, topic]);
  const choose = (v: TopicView) => {
    setView(v);
    if (mode === "remember") setRemembered({ ...remembered, [topic]: v });
  };
  return [view, choose];
}
