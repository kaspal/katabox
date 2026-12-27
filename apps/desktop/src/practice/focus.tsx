// Focus sessions (expansion M10, ADR 0037): work and break periods on the wall clock, a
// timer in the side menu, an in-app notice when the phase changes (no OS notifications),
// and the finished sessions with what happened in them on Progress → Overview.
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Coffee, Square, Timer } from "lucide-react";
import type { FocusCurrent } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { formatClock } from "@/lib/modes";
import { useSetting } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { useRemaining } from "@/practice/interview";

const keys = { current: ["focus_current"] as const, sessions: ["focus_sessions"] as const };

export function useFocusCurrent() {
  return useQuery({ queryKey: keys.current, queryFn: () => api.focusCurrent() });
}

export function useFocusSessions() {
  return useQuery({ queryKey: keys.sessions, queryFn: () => api.focusSessions() });
}

export function useFocusActions() {
  const qc = useQueryClient();
  const done = () => {
    void qc.invalidateQueries({ queryKey: keys.current });
    void qc.invalidateQueries({ queryKey: keys.sessions });
  };
  const start = useMutation({
    mutationFn: ({ work, brk }: { work: number; brk: number }) => api.focusStart(work, brk),
    onSuccess: done,
  });
  const stop = useMutation({ mutationFn: () => api.focusStop(), onSuccess: done });
  return { start, stop };
}

const num = (v: unknown, d: number, lo: number, hi: number) =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : d;
export const useFocusWork = () => useSetting<number>("focus.work", 25, (v) => num(v, 25, 5, 120));
export const useFocusBreak = () => useSetting<number>("focus.break", 5, (v) => num(v, 5, 1, 60));

/** The phase and when it ends (UTC ms), from the start and the two lengths. */
export function phaseOf(c: FocusCurrent, now: number): { phase: "work" | "break"; endsAt: number; cycle: number } {
  const work = c.work_min * 60_000;
  const cycle = work + c.break_min * 60_000;
  const elapsed = Math.max(0, now - c.started_at);
  const k = Math.floor(elapsed / cycle);
  const into = elapsed % cycle;
  const base = c.started_at + k * cycle;
  return into < work
    ? { phase: "work", endsAt: base + work, cycle: k + 1 }
    : { phase: "break", endsAt: base + cycle, cycle: k + 1 };
}

/** The running session: its phase, where its cycle is, and the seconds left. */
function useFocusPhase() {
  const current = useFocusCurrent();
  const c = current.data ?? null;
  const p = c ? phaseOf(c, Date.now()) : null;
  const remaining = useRemaining(p?.endsAt ?? null);
  return p && remaining !== null ? { ...p, remaining } : null;
}

/** The phase and time left, with Stop: at the bottom of the side menu, and in the solve
 * page's header in focus mode, which hides the menu. */
export function FocusTimer({ place }: { place: "menu" | "header" }) {
  const { t } = useTranslation();
  const p = useFocusPhase();
  const { stop } = useFocusActions();
  if (!p) return null;
  const Icon = p.phase === "work" ? Timer : Coffee;
  const time = formatClock(p.remaining);
  const menu = place === "menu";
  return (
    <div
      className={cn(
        "flex flex-none items-center rounded-lg border border-card-line bg-accent text-sm",
        menu ? "w-20 flex-col gap-0.5 pt-2 pb-1 narrow:w-14 low:pt-1 low:pb-0" : "h-10 gap-2 pr-1 pl-3",
      )}
      data-testid="focus-timer"
      data-phase={p.phase}
    >
      <Icon aria-hidden className={cn("size-4", menu && "low:hidden")} />
      <span className="font-mono font-bold tabular-nums narrow:text-xs" aria-label={t(`focus.chip.${p.phase}`, { time })}>
        {time}
      </span>
      <span className={cn("max-w-full text-center text-xs leading-tight text-muted-foreground", menu && "narrow:hidden low:hidden")}>
        {t(`focus.phase.${p.phase}`)}
      </span>
      <Button
        size="icon-xs"
        variant="ghost"
        className={menu ? "w-full" : undefined}
        onClick={() => stop.mutate()}
        aria-label={t("focus.stop")}
        title={t("focus.stop")}
        data-testid="focus-stop"
      >
        <Square aria-hidden />
      </Button>
    </div>
  );
}

/** Says when work turns into a break and back; on every page, also in focus mode. */
export function FocusNotice() {
  const { t } = useTranslation();
  const p = useFocusPhase();
  const [notice, setNotice] = useState<{ text: string; phase: "work" | "break" } | null>(null);
  const last = useRef<string | null>(null);
  const key = p ? `${p.phase}:${p.cycle}` : null;
  useEffect(() => {
    if (key && last.current && last.current !== key && p) {
      setNotice({ text: t(p.phase === "work" ? "focus.toWork" : "focus.toBreak"), phase: p.phase });
      const id = window.setTimeout(() => setNotice(null), 8000);
      last.current = key;
      return () => window.clearTimeout(id);
    }
    last.current = key;
  }, [key]);
  if (!notice) return null;
  const Icon = notice.phase === "work" ? Timer : Coffee;
  return (
    <div
      role="status"
      data-testid="focus-notice"
      className="fixed right-5 bottom-5 z-50 flex items-center gap-2.5 rounded-xl border bg-popover px-5 py-4 text-sm font-semibold shadow-card"
    >
      <Icon aria-hidden className="size-4" />
      {notice.text}
    </div>
  );
}

/** Progress → Overview: start a session, and the last sessions with their summary. */
export function FocusCard() {
  const { t, i18n } = useTranslation();
  const current = useFocusCurrent();
  const sessions = useFocusSessions();
  const { start, stop } = useFocusActions();
  const [work, setWork] = useFocusWork();
  const [brk, setBreak] = useFocusBreak();
  const running = current.data ?? null;
  const fmt = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" });
  return (
    <div className="space-y-3" data-testid="focus-card">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">{t("focus.work")}</span>
          <Input
            type="number"
            min={5}
            max={120}
            value={work}
            onChange={(e) => setWork(Number.parseInt(e.target.value, 10) || 25)}
            className="h-8 w-20"
            disabled={running !== null}
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="text-muted-foreground">{t("focus.break")}</span>
          <Input
            type="number"
            min={1}
            max={60}
            value={brk}
            onChange={(e) => setBreak(Number.parseInt(e.target.value, 10) || 5)}
            className="h-8 w-20"
            disabled={running !== null}
          />
        </label>
        {running ? (
          <Button size="sm" variant="outline" onClick={() => stop.mutate()} data-testid="focus-card-stop">
            <Square aria-hidden />
            {t("focus.stop")}
          </Button>
        ) : (
          <Button size="sm" onClick={() => start.mutate({ work, brk })} data-testid="focus-start">
            <Timer aria-hidden />
            {t("focus.start")}
          </Button>
        )}
      </div>
      {(sessions.data?.length ?? 0) === 0 ? (
        <p className="text-sm text-muted-foreground">{t("focus.none")}</p>
      ) : (
        // The recent sessions on one line (Stage F5): a chip each, the date and length in mono,
        // what was done in small print.
        <ul className="flex flex-wrap gap-2 text-xs" data-testid="focus-sessions">
          {sessions.data!.slice(0, 5).map((s) => (
            <li
              key={s.started_at}
              className="flex items-center gap-2 rounded-full border-[1.5px] border-border bg-chip px-3 py-1"
              title={t("focus.summary", s.summary)}
            >
              <span className="font-mono font-bold">{fmt.format(new Date(s.started_at))}</span>
              <span className="font-mono tabular-nums text-muted-foreground">
                {t("focus.length", { minutes: Math.round((s.ended_at - s.started_at) / 60_000), cycles: s.cycles })}
              </span>
              <span className="text-muted-foreground">{t("focus.summary", s.summary)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
