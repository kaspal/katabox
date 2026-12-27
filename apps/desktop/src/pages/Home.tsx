// Home (ADR 0041, 0052; mockup A1): the next thing on the path as a large picture, today's
// session beside it, every step of the path, what else to watch, and four small cards. At
// most one picture moves.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Search } from "lucide-react";
import { openPalette } from "@/app/shortcuts";
import { Card } from "@/components/parts";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Skeleton } from "@/components/ui/skeleton";
import { usePracticePrefs } from "@/lib/practice";
import { useProblems } from "@/lib/queries";
import { FreshCard, PlanCard, SolvedCard, WeekCard } from "@/practice/home/cards";
import { Hero, heroOf } from "@/practice/home/Hero";
import { PathRow } from "@/practice/home/PathRow";
import { useHomePath } from "@/practice/home/path";
import { useSession } from "@/practice/home/session";
import { TodayBox } from "@/practice/home/Today";
import { useWatchNext, WatchNext } from "@/practice/home/WatchNext";

export { relativeTime } from "@/lib/time";

/** "morning" before 12:00, "afternoon" before 18:00, else "evening". */
export function greetingFor(hour: number): "morning" | "afternoon" | "evening" {
  return hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
}

const HERO = "relative min-h-[340px] overflow-hidden low:min-h-[320px]";

export function Home() {
  const { t, i18n } = useTranslation();
  const prefs = usePracticePrefs();
  const home = useHomePath(), problems = useProblems();
  const s = useSession(home.progress), session = s.session;
  const next = useWatchNext(home.error ? null : home.progress);
  const [moving, setMoving] = useState<{ row: "path" | "watch"; id: string } | null>(null);
  const inRow = (row: "path" | "watch") => ({ moving: moving?.row === row ? moving.id : null, onMove: (id: string | null) => setMoving(id === null ? null : { row, id }) });
  const now = new Date();
  const date = new Intl.DateTimeFormat(i18n.language, { weekday: "long", month: "long", day: "numeric" }).format(now);
  const minutes = session?.totalMinutes ?? 0;
  const brandNew = problems.data !== undefined && !problems.data.some((p) => p.status === "solved");
  const inSession = (session?.items ?? []).flatMap((i) => (i.topicId ? [i.topicId] : []));
  const done = home.progress && home.progress.current >= home.progress.steps.length;
  const pick = home.progress === undefined || (done && next.pending) ? undefined : heroOf(home.progress, done ? next.picks(inSession)[0] : undefined, next.viewed);
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1840px] flex-col gap-4 px-8 pt-5 pb-6 narrow:px-5 low:gap-3 low:pt-4 low:pb-4">
      {/* The page's title for assistive tech; the greeting below is the visible heading. */}
      <h1 className="sr-only">{t("home.title")}</h1>
      <header className="flex flex-none flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-96">
          <h2 className="text-[30px] leading-[1.15] font-[750] tracking-[-0.02em] narrow:text-[28px]" data-testid="home-greeting">
            {t(`home.greeting.${greetingFor(now.getHours())}`)} {session && session.items.length > 0 && !session.firstOpen ? t("home.allSet") : minutes > 0 ? t("home.ready", { minutes }) : null}
          </h2>
          <p className="mt-1 text-muted-foreground">
            <span className="inline-block font-semibold first-letter:uppercase" data-testid="home-date">
              {date}
            </span>
            . {t(brandNew ? "home.subtitleNew" : "home.subtitle")}
          </p>
        </div>
        <button type="button" onClick={openPalette} className="flex h-12 w-[380px] flex-none items-center gap-3 rounded-lg border border-card-line bg-card px-[18px] text-left text-muted-foreground hover:bg-chip narrow:w-auto" data-testid="home-search">
          <Search aria-hidden className="size-[18px] flex-none" />
          <span className="flex-1 whitespace-nowrap">{t("home.search")}</span>
          <kbd className="flex-none font-mono text-[13px]">Ctrl K</kbd>
        </button>
      </header>

      <div className="grid flex-[1_0_auto] grid-cols-[minmax(0,1fr)_420px] gap-4 max-[1399px]:grid-cols-[minmax(0,1fr)_370px] narrow:grid-cols-1 low:gap-3">
        {pick ? (
          <Hero pick={pick} path={home.progress ?? null} hold={moving !== null} className={HERO} />
        ) : (
          <Card className={HERO}>{home.error ? <div className="p-6"><ErrorNotice error={home.error} onRetry={home.refetch} /></div> : pick === undefined && <Skeleton className="absolute inset-0 rounded-none" />}</Card>
        )}
        <TodayBox session={session} isPending={s.isPending} error={s.error} onRetry={s.refetch} />
      </div>

      <PathRow home={home} {...inRow("path")} />
      <WatchNext next={next} exclude={[...inSession, ...(pick ? [pick.topic.id] : [])]} {...inRow("watch")} />

      <div className="grid flex-none gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))] low:gap-3" data-testid="home-cards">
        <WeekCard />
        <FreshCard />
        <SolvedCard />
        {prefs.plan && <PlanCard />}
      </div>
    </div>
  );
}
