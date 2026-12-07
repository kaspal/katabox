// The AI interviewer's debrief (ADR 0048), shown beside the judge's scorecard and clearly apart
// from it: phase notes per problem, a 1–5 rubric labelled as the AI's opinion, strengths, and
// links Rust validated. Asked once, on a click, after the session ends; then stored.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Loader2, ShieldAlert } from "lucide-react";
import type { AiInterviewView, DebriefOut } from "@/bindings";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { queryKeys } from "@/lib/queries";
import { PractiseLinkItem, ScoreDots } from "@/tutor/ReviewAnswer";
import { TutorError } from "@/tutor/parts";
import { errorState, newRequestId, type TutorState } from "@/tutor/useTutorRequest";

const RUBRIC = ["communication", "problem_solving", "code_quality", "testing", "complexity_analysis"] as const;

export function DebriefBody({ debrief, titles }: { debrief: DebriefOut; titles: Map<string, string> }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4 text-sm" data-testid="debrief">
      <section aria-labelledby="debrief-rubric" className="space-y-1.5">
        <h4 id="debrief-rubric" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("interviewer.debrief.rubric")}
        </h4>
        <ul className="space-y-1.5" data-testid="debrief-rubric">
          {RUBRIC.map((k) => {
            const s = debrief.rubric[k];
            return (
              <li key={k} className="grid grid-cols-[10rem_auto_1fr] items-start gap-x-3">
                <span>{t(`interviewer.debrief.criteria.${k}`)}</span>
                <span className="flex items-center gap-1.5 tabular-nums">
                  <ScoreDots score={s.score} />
                  <span>{t("tutor.review.score", { score: s.score })}</span>
                </span>
                <span className="text-muted-foreground">{s.why}</span>
              </li>
            );
          })}
        </ul>
      </section>
      {debrief.problems.map((p) => (
        <section key={p.problem_id} className="space-y-1">
          <h4 className="font-medium">{titles.get(p.problem_id) ?? p.problem_id}</h4>
          <ul className="space-y-1">
            {p.phases.map((n, i) => (
              <li key={i}>
                <span className="font-medium">{t(`interviewer.phases.${n.phase}`)}:</span> {n.note}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {(debrief.strengths ?? []).length > 0 && (
        <section className="space-y-1">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("interviewer.debrief.strengths")}</h4>
          <ul className="list-disc space-y-0.5 pl-5">
            {debrief.strengths!.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </section>
      )}
      {(debrief.practise ?? []).length > 0 && (
        <section className="space-y-1">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("interviewer.debrief.practise")}</h4>
          <ul className="space-y-1">
            {debrief.practise!.map((l, i) => (
              <li key={i}>
                <PractiseLinkItem link={l} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** A finished session's interviewer: the debrief, or the button that asks for it. */
export function InterviewDebrief({ sessionId, titles }: { sessionId: number; titles: Map<string, string> }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { lang } = usePrefs();
  const key = queryKeys.aiInterviewFor(sessionId);
  const view = useQuery({ queryKey: key, queryFn: () => api.aiInterviewForSession(sessionId) });
  const [state, setState] = useState<TutorState>({ kind: "idle" });
  const set = (v: AiInterviewView) => qc.setQueryData(key, v);

  if (!view.data) return null;
  const v = view.data;
  const ask = async () => {
    const id = newRequestId();
    setState({ kind: "loading", id });
    try {
      set(await api.aiInterviewDebrief(sessionId, lang, id));
      void qc.invalidateQueries({ queryKey: queryKeys.aiUsage });
      setState({ kind: "idle" });
    } catch (e) {
      const s = errorState(e);
      setState(s.kind === "error" && s.code !== "ai_cancelled" ? s : { kind: "idle" });
    }
  };
  const showAnyway = async () => {
    if (!window.confirm(t("interviewer.debrief.showConfirm"))) return;
    try {
      set(await api.aiInterviewShowDebrief(sessionId));
      void qc.invalidateQueries({ queryKey: queryKeys.aiAssisted });
    } catch (e) {
      setState(errorState(e));
    }
  };

  return (
    <section className="space-y-3 rounded-lg border border-dashed p-4" aria-labelledby={`debrief-h-${sessionId}`} data-testid="interview-debrief">
      <header className="space-y-0.5">
        <h3 id={`debrief-h-${sessionId}`} className="flex items-center gap-1.5 font-semibold">
          <Bot aria-hidden className="size-4" />
          {t("interviewer.debrief.title")}
        </h3>
        <p className="text-xs text-muted-foreground">{t("interviewer.debrief.apart")}</p>
      </header>
      {v.debrief ? (
        <DebriefBody debrief={v.debrief} titles={titles} />
      ) : v.debrief_held ? (
        <div className="space-y-2 text-sm" data-testid="debrief-held">
          <p className="flex items-start gap-2">
            <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t("interviewer.debrief.held")}
          </p>
          <Button variant="outline" size="sm" onClick={() => void showAnyway()}>
            {t("tutor.held.show")}
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">{t("interviewer.debrief.intro")}</p>
          <Button size="sm" onClick={() => void ask()} disabled={state.kind === "loading"} data-testid="debrief-ask">
            {state.kind === "loading" && <Loader2 aria-hidden className="size-4 animate-spin" />}
            {t("interviewer.debrief.ask")}
          </Button>
        </div>
      )}
      {state.kind === "error" && <TutorError code={state.code} message={state.message} onRetry={() => void ask()} />}
    </section>
  );
}
