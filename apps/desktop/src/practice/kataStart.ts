// Starting a kata and going to its first open problem: the same from the Practice page and
// the Kata page (ADR 0033, 0052).
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import type { KataKind, KataView } from "@/bindings";
import { api } from "@/lib/api";
import { useInvalidateKata } from "@/lib/kata";
import { usePrefs } from "@/lib/prefs";
import { useToday } from "@/lib/today";

/** The problem to go on with: the first one not solved yet, else the first. */
export const openProblem = (view: KataView) => view.problems.find((p) => p.attempt?.solved_at == null) ?? view.problems[0] ?? null;

export function useStartKata() {
  const { lang } = usePrefs();
  const today = useToday();
  const navigate = useNavigate();
  const invalidate = useInvalidateKata();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const start = async (kind: KataKind, source: string | null) => {
    setBusy(true);
    setError(null);
    try {
      const view = await api.startKata({ kind, source, problems: [], today }, lang);
      invalidate();
      const first = view.problems[0];
      if (first) void navigate({ to: "/problems/$problemId", params: { problemId: first.id }, search: { kata: view.started_at } });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return { start, busy, error, setError };
}
