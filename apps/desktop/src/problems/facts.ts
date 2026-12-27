// What the user did with each problem, for the list: the best time and what is getting rusty.
// Both come from the kata overview (ADR 0033), which has the only rule for "rusty".
import { useMemo } from "react";
import { formatDuration, useKataOverview } from "@/lib/kata";

export function useProblemFacts(): { best: Map<string, string>; rusty: Set<string>; pending: boolean } {
  const { data, isPending } = useKataOverview();
  return useMemo(
    () => ({
      best: new Map((data?.bests ?? []).flatMap((b) => (b.best_time_ms === null ? [] : [[b.problem_id, formatDuration(b.best_time_ms)] as const]))),
      rusty: new Set((data?.rusty ?? []).map((r) => r.problem_id)),
      pending: isPending,
    }),
    [data, isPending],
  );
}
export const useBest = (problem: string) => useProblemFacts().best.get(problem);
