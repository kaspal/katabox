// The stress lab (expansion M8, ADR 0036): write a slow but obviously correct brute force
// beside your solution, then let kb-app run both on many small inputs in the sandbox until
// they disagree. A disagreement can be shrunk, debugged or added to the custom tests.
import { useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2, Plus, Square, TriangleAlert } from "lucide-react";
import type { Language, StressEvent, StressResult } from "@/bindings";
import { Button } from "@/components/ui/button";
import { ProgressStrip } from "@/components/parts";
import { cn } from "@/lib/utils";
import { ErrorNotice } from "@/components/ErrorNotice";
import { VerdictBadge } from "@/components/Verdict";
import { api, type CustomInput } from "@/lib/api";
import { DebugThisCase } from "@/workspace/debug/context";
import { CodeEditor } from "@/workspace/editor/CodeEditor";
import { ShrinkContext, ShrinkPanel } from "@/workspace/results/Shrink";

const SAVE_MS = 800;
const BLOCK = "overflow-auto rounded-lg border border-card-line bg-accent px-3 py-2 font-mono text-[13px] whitespace-pre-wrap";

const show = (input: CustomInput) =>
  Object.entries(input)
    .map(([k, v]) => `${k} = ${typeof v === "string" && k === "stdin" ? `\n${v}` : JSON.stringify(v)}`)
    .join("\n");

const text = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));

type State =
  | { kind: "idle" }
  | { kind: "running"; progress: StressEvent | null }
  | { kind: "done"; result: StressResult }
  | { kind: "error"; error: unknown };

export function StressPanel({
  problemId,
  language,
  mode,
}: {
  problemId: string;
  language: Language;
  mode: "function" | "program" | "sql";
}) {
  const { t } = useTranslation();
  const ctx = useContext(ShrinkContext);
  const [brute, setBrute] = useState<string | null>(null);
  const [state, setState] = useState<State>({ kind: "idle" });
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef("");

  // The saved brute force, else the language's starter.
  useEffect(() => {
    let live = true;
    setBrute(null);
    setState({ kind: "idle" });
    if (mode === "sql") return;
    void (async () => {
      const saved = await api.stressBrute(problemId, language).catch(() => null);
      const text = saved ?? (await api.getStub(problemId, language).catch(() => ""));
      if (live) {
        latest.current = text;
        setBrute(text);
      }
    })();
    return () => {
      live = false;
      window.clearTimeout(timer.current);
    };
  }, [problemId, language, mode]);

  if (mode === "sql") {
    return (
      <p role="status" className="p-5 text-muted-foreground" data-testid="stress-unavailable">
        {t("stress.sql")}
      </p>
    );
  }
  if (!ctx) return null;

  const onBrute = (code: string) => {
    latest.current = code;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void api.saveStressBrute(problemId, language, code).catch(() => {}), SAVE_MS);
  };

  const start = async () => {
    window.clearTimeout(timer.current);
    await api.saveStressBrute(problemId, language, latest.current).catch(() => {});
    setState({ kind: "running", progress: null });
    try {
      const result = await api.stressTest(problemId, language, ctx.code(), latest.current, (e) =>
        setState({ kind: "running", progress: e }),
      );
      setState({ kind: "done", result });
    } catch (error) {
      setState({ kind: "error", error });
    }
  };

  const running = state.kind === "running";
  const p = running ? state.progress : null;
  const r = state.kind === "done" ? state.result : null;

  const tested = r?.tested ?? p?.tested ?? 0;
  return (
    <div className="grid min-h-full content-start gap-4 p-4 @[700px]:h-full @[700px]:grid-cols-[1.25fr_1fr] @[700px]:content-stretch" data-testid="stress-panel">
      <section className="flex min-h-64 min-w-0 flex-col overflow-hidden rounded-card border border-card-line bg-accent" aria-labelledby="stress-slow">
        <div className="flex-none px-[18px] pt-3.5 pb-2">
          <h4 id="stress-slow" className="text-[15px] font-bold">
            {t("stress.slow")}
          </h4>
          <p className="text-[13px] text-muted-foreground">{t("stress.intro")}</p>
        </div>
        <div className="min-h-0 flex-1 border-t border-card-line bg-card" data-testid="stress-brute">
          {brute !== null && (
            <CodeEditor
              docKey={`stress:${problemId}:${language}`}
              value={brute}
              lang={language}
              ariaLabel={t("stress.bruteLabel", { language: t(`languages.${language}`) })}
              onChange={onBrute}
              readOnly={running}
            />
          )}
        </div>
      </section>
      <div className="flex min-w-0 flex-col gap-3 @[700px]:min-h-0 @[700px]:overflow-auto @[700px]:pr-2">
        {(running || r) && (
          <div>
            <p className="text-[34px] leading-tight font-[780] tracking-[-0.02em] tabular-nums" data-testid="stress-count">
              {t("stress.inputs", { count: tested })}
            </p>
            {running && (
              <p className="flex items-center gap-1.5 text-muted-foreground" role="status" data-testid="stress-running">
                <Loader2 aria-hidden className="size-4 animate-spin" />
                {p ? t("stress.progress", { rounds: p.rounds, max: p.max_rounds, tested: p.tested }) : t("stress.starting")}
              </p>
            )}
            {p && <ProgressStrip value={p.rounds} total={p.max_rounds} tone="primary" className="mt-2.5 h-2.5" />}
          </div>
        )}
        {state.kind === "error" && <ErrorNotice error={state.error} onRetry={() => void start()} />}
        {r && (
          <section className="space-y-3" data-testid="stress-done" aria-label={t("stress.title")}>
            <h5 className="flex flex-wrap items-center gap-2 font-semibold">
              {t(`stress.stopped.${r.stop}`, { tested: r.tested, rounds: r.rounds })}
              {r.verdict && <VerdictBadge verdict={r.verdict} />}
            </h5>
            {r.source === "random" && (
              <p className="flex items-start gap-1.5 text-[13px] text-muted-foreground" data-testid="stress-random">
                <TriangleAlert aria-hidden className="mt-0.5 size-3.5 flex-none" />
                {t("stress.random")}
              </p>
            )}
            {r.message && <pre className={BLOCK}>{r.message.text}</pre>}
            {(r.input || (r.stop === "found" && r.expected !== null)) && (
              <div className={cn("space-y-2 rounded-xl px-4 py-3 font-mono text-[13px] leading-relaxed", r.stop === "found" ? "bg-bad-soft" : "bg-accent")}>
                {r.input && (
                  <pre className="whitespace-pre-wrap [overflow-wrap:anywhere]" data-testid="stress-input">
                    {show(r.input)}
                  </pre>
                )}
                {r.stop === "found" && r.expected !== null && (
                  <dl className="space-y-1 [overflow-wrap:anywhere]">
                    <div>
                      <dt className="mr-2 inline font-sans font-semibold">{t("stress.bruteOutput")}</dt>
                      <dd className="inline whitespace-pre-wrap">{text(r.expected)}</dd>
                    </div>
                    <div>
                      <dt className="mr-2 inline font-sans font-semibold">{t("stress.yourOutput")}</dt>
                      <dd className="inline whitespace-pre-wrap">{r.actual === null ? "—" : text(r.actual)}</dd>
                    </div>
                  </dl>
                )}
              </div>
            )}
            {r.stop === "found" && r.input && (
              <div className="flex flex-wrap items-center gap-2">
                <DebugThisCase input={r.input} label={t("stress.title")} />
                <Button size="sm" variant="secondary" onClick={() => ctx.addCustom(r.input!)}>
                  <Plus aria-hidden />
                  {t("results.shrink.addToTests")}
                </Button>
                {mode === "function" && <ShrinkPanel input={r.input} />}
              </div>
            )}
          </section>
        )}
        <div className="mt-auto pt-1">
          {running ? (
            <Button size="lg" variant="secondary" onClick={() => void api.cancelStress()}>
              <Square aria-hidden />
              {t("stress.stop")}
            </Button>
          ) : (
            <Button size="lg" onClick={() => void start()} disabled={brute === null || ctx.disabledReason !== null} title={ctx.disabledReason ?? undefined} data-testid="stress-start">
              {t("stress.start")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
