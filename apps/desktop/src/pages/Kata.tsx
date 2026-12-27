// Kata drills (expansion M1, ADR 0033, 0052): pick a set of solved problems, re-solve them
// from memory against the clock, with the editor starting from the starter code. Bests and
// past katas stand beside it.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Check, Play, Square } from "lucide-react";
import type { KataView } from "@/bindings";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Mark, Page, SideBox, rowClass } from "@/components/parts";
import { DifficultyLabel } from "@/components/Semantic";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatDuration, useInvalidateKata, useKataOptions } from "@/lib/kata";
import { usePrefs } from "@/lib/prefs";
import { KataClock, KatasTab } from "@/practice/kata";
import { KataMenus } from "@/practice/KataMenus";
import { useStartKata } from "@/practice/kataStart";

export function Kata() {
  const { t } = useTranslation();
  const { lang } = usePrefs();
  const options = useKataOptions();
  const invalidate = useInvalidateKata();
  const kata = useStartKata();
  const [ending, setEnding] = useState(false);
  const [ended, setEnded] = useState<KataView | null>(null);
  const busy = kata.busy || ending;

  const end = async () => {
    setEnding(true);
    kata.setError(null);
    try {
      setEnded(await api.endKata(lang));
      invalidate();
    } catch (e) {
      kata.setError(e);
    } finally {
      setEnding(false);
    }
  };

  const o = options.data;
  const running = o?.running ?? null;
  return (
    <Page title={t("kata.title")} lead={<span className="block max-w-[92ch]">{t("kata.intro")}</span>}>
      {kata.error !== null && <ErrorNotice error={kata.error} />}
      <div className="grid items-start gap-5 min-[1120px]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          {options.isPending ? (
            <Skeleton className="h-40 w-full" />
          ) : options.isError ? (
            <ErrorNotice error={options.error} />
          ) : running ? (
            <SideBox title={t("kata.running")} note={<KataClock view={running} />} data-testid="kata-running">
              <KataProblemList view={running} />
              <Button variant="secondary" className="self-start" onClick={() => void end()} disabled={busy}>
                <Square aria-hidden />
                {t("kata.end")}
              </Button>
            </SideBox>
          ) : (
            <>
              {ended && (
                <SideBox title={t("kata.summary", { solved: ended.solved, total: ended.problems.length })} data-testid="kata-summary">
                  <KataProblemList view={ended} />
                </SideBox>
              )}
              <SideBox title={t("kata.daily.title")} data-testid="kata-daily">
                {o!.daily.length === 0 ? (
                  <>
                    <p className="text-muted-foreground">{t("kata.daily.none")}</p>
                    <Button asChild className="self-start">
                      <Link to="/library">{t("practice.hub.kata.find")}</Link>
                    </Button>
                  </>
                ) : o!.daily_session ? (
                  <p className="text-muted-foreground" data-testid="kata-daily-done">
                    {t("kata.daily.done", { solved: o!.daily_session.solved, total: o!.daily_session.problems.length })}
                  </p>
                ) : (
                  <>
                    <p className="text-muted-foreground">{t("kata.daily.intro")}</p>
                    <ul className="flex flex-col gap-2">
                      {o!.daily.map((p) => (
                        <li key={p.id} className={rowClass(false, "min-h-12 hover:bg-accent")}>
                          <span className="font-semibold">{p.title}</span>
                          <DifficultyLabel difficulty={p.difficulty} className="ml-auto" />
                        </li>
                      ))}
                    </ul>
                    <Button size="lg" className="self-start" onClick={() => void kata.start("daily", null)} disabled={busy}>
                      <Play aria-hidden />
                      {t("kata.daily.start")}
                    </Button>
                  </>
                )}
              </SideBox>
              <SideBox title={t("kata.sets.title")}>
                <p className="text-muted-foreground">{t("kata.sets.intro")}</p>
                <KataMenus options={o} busy={busy} onStart={(kind, source) => void kata.start(kind, source)} />
              </SideBox>
            </>
          )}
        </div>
        <SideBox title={t("kata.bests")}>
          <KatasTab onKataPage />
        </SideBox>
      </div>
    </Page>
  );
}

/** The problems of a session with their state: solved (with the time), tried, or not yet. */
export function KataProblemList({ view }: { view: KataView }) {
  const { t } = useTranslation();
  const open = view.ended_at === null;
  return (
    <ol className="flex flex-col gap-2" data-testid="kata-problems">
      {view.problems.map((p, i) => {
        const a = p.attempt;
        const solved = a?.solved_at != null;
        return (
          <li key={p.id} className={rowClass(false, "flex-wrap gap-y-2 hover:bg-accent")}>
            <Mark tone={solved ? "ok" : "plain"}>{solved ? <Check aria-hidden strokeWidth={3} /> : i + 1}</Mark>
            <span className="min-w-0 flex-1 basis-48">
              <span className="flex flex-wrap items-center gap-x-3">
                <span className="font-semibold">{p.title}</span>
                <DifficultyLabel difficulty={p.difficulty} />
              </span>
              <span className="block text-[13px] text-muted-foreground tabular-nums">
                {solved
                  ? t("kata.solvedIn", { time: formatDuration(a!.time_ms ?? 0), count: a!.submits })
                  : a
                    ? t("kata.tried", { count: a.submits })
                    : t("kata.notYet")}
                {p.best_time_ms !== null && ` · ${t("kata.best", { time: formatDuration(p.best_time_ms) })}`}
              </span>
            </span>
            {open && (
              <Button asChild variant={solved ? "ghost" : "secondary"}>
                <Link to="/problems/$problemId" params={{ problemId: p.id }} search={{ kata: view.started_at }} aria-label={`${solved ? t("kata.again") : t("kata.open")}: ${p.title}`}>
                  {solved ? t("kata.again") : t("kata.open")}
                </Link>
              </Button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
