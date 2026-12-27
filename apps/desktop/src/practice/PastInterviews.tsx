// Past mock interviews (ADR 0020, 0045), on Progress and beside the set-up: a line each,
// opening to the scorecard and, for an AI interview, its debrief.
import { useTranslation } from "react-i18next";
import { Bot, ChevronRight } from "lucide-react";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Skeleton } from "@/components/ui/skeleton";
import { useInterviews } from "@/lib/modes";
import { useAiInterviewSessions } from "@/lib/queries";
import { localToday } from "@/lib/today";
import { Scorecard } from "@/practice/interview";
import { formatDay } from "@/practice/shared";
import { InterviewDebrief } from "@/tutor/InterviewDebrief";

export function PastInterviews() {
  const { t, i18n } = useTranslation();
  const interviews = useInterviews(), sessions = useAiInterviewSessions();
  const withAi = new Set(sessions.data ?? []), all = interviews.data ?? [];
  if (interviews.isPending) return <Skeleton className="h-24 w-full" />;
  if (interviews.isError) return <ErrorNotice error={interviews.error} />;
  if (all.length === 0) return <p className="text-muted-foreground">{t("practice.interview.none")}</p>;
  return (
    <ul className="flex flex-col gap-2" data-testid="interview-history">
      {all.map((iv) => (
        <li key={iv.id} className="rounded-xl border border-card-line bg-accent">
          <details className="group">
            <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-4 py-2.5 hover:bg-chip [&::-webkit-details-marker]:hidden">
              <ChevronRight aria-hidden className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
              <span className="font-semibold">{formatDay(localToday(new Date(iv.started_at)), i18n.language)}</span>
              <span>{t("practice.interview.solved", { solved: iv.solved, total: iv.problems.length })}</span>
              <span className="text-muted-foreground">{t("practice.interview.minutes", { count: iv.duration_s / 60 })}</span>
              <span className="text-muted-foreground">{t(`practice.interview.mixes.${iv.mix}` as "practice.interview.title")}</span>
              <span className="text-muted-foreground">{t("practice.interview.firstTry", { count: iv.first_try })}</span>
              {withAi.has(iv.id) && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-chip px-2 py-0.5 text-[13px]" data-testid="history-ai-interview">
                  <Bot aria-hidden className="size-4" />
                  {t("interviewer.history")}
                </span>
              )}
            </summary>
            <div className="flex flex-col gap-3 border-t border-card-line p-4">
              <Scorecard result={iv} />
              {withAi.has(iv.id) && <InterviewDebrief sessionId={iv.id} titles={new Map(iv.titles)} />}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
