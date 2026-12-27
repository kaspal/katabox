// Mock interview (ADR 0020, 0052): setup, the running session, and the scorecard when it ends.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, Bot, Square } from "lucide-react";
import type { InterviewResult } from "@/bindings";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Page, SideBox } from "@/components/parts";
import { DifficultyLabel, usePatternLabel } from "@/components/Semantic";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatClock, useInterviewActive, useInvalidateInterview } from "@/lib/modes";
import { usePrefs } from "@/lib/prefs";
import { useAiInterview } from "@/lib/queries";
import { InterviewSetup } from "@/practice/InterviewSetup";
import { Scorecard, useRemaining } from "@/practice/interview";
import { PastInterviews } from "@/practice/PastInterviews";
import { InterviewDebrief } from "@/tutor/InterviewDebrief";

export function Interview() {
  const { t } = useTranslation();
  const { lang } = usePrefs();
  const active = useInterviewActive();
  const aiInterview = useAiInterview(!!active.data);
  const invalidate = useInvalidateInterview();
  const patternLabel = usePatternLabel();
  const remaining = useRemaining(active.data?.ends_at ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [result, setResult] = useState<InterviewResult | null>(null);

  const end = async () => {
    setBusy(true);
    try {
      setResult(await api.endInterview(lang));
      invalidate();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title={t("practice.interview.title")} lead={<span className="block max-w-[92ch]">{t("practice.interview.intro")}</span>}>
      {error !== null && <ErrorNotice error={error} />}
      {active.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : active.data ? (
        <SideBox
          title={
            <span className="flex flex-wrap items-center gap-3">
              {t("practice.interview.running")}
              {aiInterview.data && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-chip px-2.5 py-1 text-[13px] font-semibold" data-testid="interview-ai-label">
                  <Bot aria-hidden className="size-4" />
                  {t("interviewer.label")}
                </span>
              )}
            </span>
          }
          note={
            <span className="font-mono text-[28px] leading-none font-bold text-foreground tabular-nums" data-testid="interview-remaining">
              {t("practice.interview.remaining", { time: formatClock(remaining ?? active.data.remaining_s) })}
            </span>
          }
          className="max-w-[1100px]"
          data-testid="interview-running"
        >
          <ul className="grid gap-3 min-[760px]:grid-cols-2">
            {active.data.problems.map((p) => (
              <li key={p.id} className="flex flex-col items-start gap-2 rounded-2xl border border-card-line bg-accent p-5">
                <span className="text-lg font-bold">{p.title}</span>
                <span className="mb-2 flex flex-wrap items-center gap-x-3 text-muted-foreground">
                  <DifficultyLabel difficulty={p.difficulty} />
                  {patternLabel(p.pattern)}
                </span>
                <Button asChild className="mt-auto">
                  <Link to="/problems/$problemId" params={{ problemId: p.id }} aria-label={`${t("practice.interview.open")}: ${p.title}`}>
                    {t("practice.interview.open")}
                    <ArrowRight aria-hidden />
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
          {aiInterview.data && <p className="text-muted-foreground">{t("interviewer.where")}</p>}
          <p className="text-muted-foreground">
            {t("practice.interview.languages")}: {active.data.languages.map((l) => t(`languages.${l}`)).join(", ")}
          </p>
          <Button variant="secondary" className="self-start" onClick={() => void end()} disabled={busy}>
            <Square aria-hidden />
            {t("practice.interview.end")}
          </Button>
        </SideBox>
      ) : (
        <div className="grid items-start gap-5 min-[1120px]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            {result && (
              <SideBox title={t("practice.interview.scorecard")} data-testid="interview-result">
                <Scorecard result={result} />
                <InterviewDebrief sessionId={result.id} titles={new Map(result.titles)} />
              </SideBox>
            )}
            <SideBox title={result ? t("practice.interview.again") : t("practice.interview.setup")}>
              <InterviewSetup
                onError={(e) => {
                  setError(e);
                  if (e === null) setResult(null);
                }}
              />
            </SideBox>
          </div>
          <SideBox title={t("practice.interview.history")}>
            <PastInterviews />
          </SideBox>
        </div>
      )}
    </Page>
  );
}
