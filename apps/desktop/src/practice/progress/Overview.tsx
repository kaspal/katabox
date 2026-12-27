// Progress → Overview (ADR 0052; mockups N9): the map, what is solved beside it, then the
// year, the review queue and the languages.
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ErrorNotice } from "@/components/ErrorNotice";
import { ProgressStrip, SideBox } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSolvedByLanguage } from "@/lib/modes";
import { bucketByDay, heatmapDays, useActivity, useReviewSummary } from "@/lib/progress";
import { useToday } from "@/lib/today";
import { cn } from "@/lib/utils";
import { Heatmap } from "@/practice/heatmap";
import { formatDay } from "@/practice/shared";
import { MapPane } from "./MapPane";
import { MapSide } from "./MapSide";
import { useMap } from "./useMap";

export function Overview() {
  const map = useMap();
  const [at, setAt] = useState<string | null>(null), [lit, setLit] = useState<string | null>(null);
  const go = (id: string | null) => {
    setLit(null);
    setAt(id);
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="grid flex-1 gap-4 min-[1180px]:min-h-[600px] min-[1180px]:grid-cols-[minmax(0,1fr)_340px] min-[1500px]:grid-cols-[minmax(0,1fr)_420px] min-[1180px]:grid-rows-[minmax(0,1fr)]">
        <MapPane map={map} at={at} onAt={go} lit={lit} className="h-[520px] min-[1180px]:h-auto" />
        {/* Where the page fits the window the list scrolls inside its box, not the page. */}
        <div className="relative flex min-w-0 [&>*]:flex-1">
          <MapSide map={map} at={at} onAt={go} onLit={setLit} className={at === null ? undefined : "[@media(min-height:940px)]:min-[1180px]:absolute [@media(min-height:940px)]:min-[1180px]:inset-0"} />
        </div>
      </div>
      <div className="grid flex-none grid-cols-2 gap-4 min-[1400px]:grid-cols-[minmax(0,1fr)_260px_270px]">
        <Activity className="col-span-2 min-[1400px]:col-span-1" />
        <Reviews />
        <Languages />
      </div>
    </div>
  );
}

const BOX = "gap-2 px-[22px] py-4";

function Activity({ className }: { className?: string }) {
  const { t } = useTranslation();
  const today = useToday(), activity = useActivity();
  const days = useMemo(() => heatmapDays(today), [today]);
  const perDay = useMemo(() => bucketByDay(activity.data ?? []), [activity.data]);
  const totals = useMemo(() => {
    let submissions = 0, active = 0;
    for (const d of days) {
      const a = perDay.get(d);
      if (!a) continue;
      submissions += a.submissions;
      active += 1;
    }
    return { submissions, active };
  }, [days, perDay]);
  return (
    <SideBox
      title={t("progress.heatmap.title")}
      className={cn(BOX, className)}
      data-testid="activity"
      note={
        activity.data && (
          <span className="text-[13.5px]">
            <span data-testid="stat-active">{t("progress.stats.active", { count: totals.active })}</span>, <span data-testid="stat-submissions">{t("progress.heatmap.submissions", { count: totals.submissions })}</span>
          </span>
        )
      }
    >
      {activity.isPending ? <Skeleton className="h-40 w-full" /> : activity.error ? <ErrorNotice error={activity.error} onRetry={() => void activity.refetch()} /> : <Heatmap days={days} data={perDay} />}
    </SideBox>
  );
}

function Reviews() {
  const { t, i18n } = useTranslation();
  const reviews = useReviewSummary(), r = reviews.data;
  const due = r ? r.overdue + r.due_today : 0;
  return (
    <SideBox title={t("progress.reviews.title")} className={BOX} data-testid="review-summary">
      {reviews.error ? (
        <ErrorNotice error={reviews.error} onRetry={() => void reviews.refetch()} />
      ) : !r ? (
        <Skeleton className="h-24 w-full" />
      ) : due + r.next_7_days + r.later === 0 ? (
        <p className="text-muted-foreground">{t("progress.reviews.none")}</p>
      ) : (
        <>
          <dl className="flex flex-col gap-1.5">
            {(
              [
                ["overdue", r.overdue],
                ["today", r.due_today],
                ["week", r.next_7_days],
                ["later", r.later],
              ] as const
            ).map(([k, n]) => (
              <div key={k} className="flex justify-between gap-3" data-testid={`reviews-${k}`}>
                <dt className={n > 0 && k === "overdue" ? "font-semibold text-verdict-wrong" : "text-muted-foreground"}>{t(`progress.reviews.${k}`)}</dt>
                <dd className="font-mono font-bold tabular-nums">{n}</dd>
              </div>
            ))}
          </dl>
          {r.next_due && <p className="text-[13px] text-muted-foreground">{t("progress.reviews.next", { date: formatDay(r.next_due, i18n.language) })}</p>}
          {due > 0 && (
            <Button asChild variant="secondary" className="mt-auto h-11">
              <Link to="/practice">{t("progress.reviews.reviewNow", { count: due })}</Link>
            </Button>
          )}
        </>
      )}
    </SideBox>
  );
}

function Languages() {
  const { t } = useTranslation();
  const by = useSolvedByLanguage(), rows = by.data ?? [];
  const most = Math.max(1, ...rows.map((c) => c.solved));
  return (
    <SideBox title={t("practice.patterns.byLanguage")} className={BOX}>
      {by.error ? (
        <ErrorNotice error={by.error} onRetry={() => void by.refetch()} />
      ) : by.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <ul className="flex flex-col gap-2" data-testid="solved-by-language">
          {rows.map((c) => (
            <li key={c.language} className="flex items-center gap-2.5" data-testid={`lang-${c.language}`}>
              <span className="w-[84px] flex-none text-muted-foreground">{t(`languages.${c.language}`)}</span>
              <ProgressStrip value={c.solved} total={most} tone="primary" className="flex-1" />
              <span className="min-w-6 text-right font-mono font-bold tabular-nums">{c.solved}</span>
            </li>
          ))}
        </ul>
      )}
    </SideBox>
  );
}
