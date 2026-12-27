// The results pane's Tutor tab (ADR 0045, plan D-T6): "Give me a nudge" and "Why is this
// failing?". Every request is started by a click and previewed first (unless the user turned the
// preview off). The tutor never changes a verdict: it only reads the last Run or Submit.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, ClipboardCheck, HelpCircle, Lightbulb, Loader2, Search, TextSelect, X } from "lucide-react";
import type { AiFeature, AiOutcome, AiRequest, ComplexityClass, Language, LineRange, Report } from "@/bindings";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { usePrefs } from "@/lib/prefs";
import { queryKeys, useAiConfig, useAiNudges } from "@/lib/queries";
import { ExplainAnswer, type TutorDebug } from "@/tutor/ExplainAnswer";
import { PreviewDialog } from "@/tutor/PreviewDialog";
import { ReviewAnswer } from "@/tutor/ReviewAnswer";
import { HeldBack, LineChips, TutorError, TutorFooter, TutorLockedNotice, TutorMarkdown, TutorSetupNotice } from "@/tutor/parts";
import { tutorReady, useTutorRequest, type TutorState } from "@/tutor/useTutorRequest";

export type TutorContext = {
  problemId: string;
  language: Language | null;
  /** The TypeScript entry is edited as JavaScript (ADR 0024). */
  scriptMode: boolean;
  /** The editor's code now. */
  code: string;
  /** The last Run or Submit report, and which it was. */
  report: Report | null;
  lastKind: "run" | "submit" | null;
  /** The stored submission of the last Submit. */
  submissionId: number | null;
  /** The profiler's estimate (ADR 0024) and the code it measured, when one was measured. */
  estimate?: { class: ComplexityClass; code: string } | null;
};

/** The Accepted submission a review is about: this session's last Submit when it was Accepted,
 * else the newest Accepted submission in this language. Its code comes from user.db. */
function useReviewTarget(c: TutorContext, enabled: boolean) {
  const fresh = c.lastKind === "submit" && c.report?.verdict === "accepted" ? c.submissionId : null;
  return useQuery({
    queryKey: ["ai_review_target", c.problemId, c.language, fresh],
    enabled: enabled && c.language !== null,
    queryFn: async () => {
      let id = fresh;
      if (id === null) {
        const subs = await api.listSubmissions(c.problemId);
        const best = subs
          .filter((s) => s.verdict === "accepted" && s.language === c.language)
          .sort((a, b) => b.created_at - a.created_at)[0];
        id = best?.id ?? null;
      }
      if (id === null) return null;
      const sub = await api.getSubmission(id);
      return { id, code: sub.code };
    },
  });
}

/** The request every tutor feature starts from; the feature adds its own fields. */
export function baseRequest(feature: AiFeature, c: TutorContext, lang: string, contentLang: "en" | "es"): AiRequest | null {
  if (!c.language) return null;
  return {
    feature,
    problem_id: c.problemId,
    language: c.language,
    script_mode: c.scriptMode && c.language === "typescript",
    code: c.code,
    lang,
    content_lang: contentLang,
    submission_id: null,
    run: null,
    counterexample: null,
    divergence: null,
    complexity: null,
    selection: null,
    question: null,
  };
}

/** The last result failed (not Accepted): "Why is this failing?" has something to explain. */
export const failing = (r: Report | null) => r !== null && r.verdict !== "accepted";

/** Loads the newest stored answer of `feature` for this code, once per code, into `show`. */
export function useLatest(feature: AiFeature, c: TutorContext, enabled: boolean, show: (o: AiOutcome, code: string) => void, idle: boolean) {
  const latest = useQuery({
    queryKey: ["ai_latest", feature, c.problemId, c.code],
    queryFn: () => api.aiLatest(feature, c.problemId, c.code),
    enabled: enabled && idle && c.code.trim() !== "",
    staleTime: Infinity,
    retry: false,
  });
  useEffect(() => {
    if (latest.data && idle) show(latest.data, c.code);
  }, [latest.data]);
}

function Busy({ state, onCancel }: { state: TutorState; onCancel: () => void }) {
  const { t } = useTranslation();
  if (state.kind !== "loading" && state.kind !== "preparing") return null;
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite" data-testid="tutor-loading">
      <Loader2 aria-hidden className="size-4 animate-spin" />
      {state.kind === "preparing" ? t("tutor.preparing") : t("tutor.thinking")}
      {state.kind === "loading" && (
        <Button variant="ghost" size="sm" className="gap-1" onClick={onCancel} data-testid="tutor-cancel">
          <X aria-hidden className="size-3.5" />
          {t("tutor.cancel")}
        </Button>
      )}
    </div>
  );
}

/** One feature's card: a heading, the ask button, then preview, loading, error or the answer. */
export function FeatureCard({
  id,
  icon: Icon,
  title,
  blurb,
  askLabel,
  canAsk,
  why,
  req,
  code,
  onLines,
  render,
  onAsk,
  actions,
  children,
  shown = true,
}: {
  /** Another request is open: this one keeps its answer, out of view. */
  shown?: boolean;
  id: AiFeature;
  icon: typeof Lightbulb;
  title: string;
  blurb?: string;
  /** The header's ask button (none: the card asks from its own form, `children`). */
  askLabel?: string;
  canAsk: boolean;
  /** Why the ask button is off, shown under it. */
  why?: string;
  req: ReturnType<typeof useTutorRequest>;
  code: string;
  onLines: (r: LineRange[]) => void;
  /** The answer; `stale`: the code changed since it was asked. */
  render: (o: AiOutcome, stale: boolean) => React.ReactNode;
  /** What the ask button does (default: ask). */
  onAsk?: () => void;
  /** More buttons next to the ask button. */
  actions?: React.ReactNode;
  /** Shown under the header (a form that asks). */
  children?: React.ReactNode;
}) {
  const qc = useQueryClient();
  const s = req.state;
  const busy = s.kind === "loading" || s.kind === "preparing";
  return (
    <section className="flex flex-col gap-3 rounded-card border border-card-line bg-accent px-5 py-[18px]" hidden={!shown} aria-labelledby={`tutor-${id}-h`} data-testid={`tutor-${id}`}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h3 id={`tutor-${id}-h`} className="flex items-center gap-2 text-[15px] font-bold">
            <Icon aria-hidden className="size-4" />
            {title}
          </h3>
          {blurb && <p className="text-[13px] text-muted-foreground">{blurb}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {actions}
          {askLabel && (
            <Button
              size="sm"
              onClick={() => (onAsk ? onAsk() : void req.start(false))}
              disabled={!canAsk || busy}
              data-testid={`tutor-${id}-ask`}
            >
              {askLabel}
            </Button>
          )}
        </div>
      </header>
      {children}
      {why && !canAsk && <p className="text-[13px] text-muted-foreground">{why}</p>}
      <Busy state={s} onCancel={req.cancel} />
      {s.kind === "error" && <TutorError code={s.code} message={s.message} onRetry={() => void req.start(false)} />}
      {s.kind === "done" &&
        (s.outcome.output === null ? (
          <HeldBack
            outcome={s.outcome}
            onShow={async () => {
              try {
                const shown = await api.aiShowAnyway(s.outcome.response_id);
                req.show(shown, s.code);
                void qc.invalidateQueries({ queryKey: queryKeys.aiAssisted });
              } catch {
                // The error is the same as any other request's.
              }
            }}
          />
        ) : (
          <div className="space-y-3" data-testid={`tutor-${id}-answer`}>
            {render(s.outcome, s.code !== code)}
            <TutorFooter outcome={s.outcome} stale={s.code !== code} onAgain={() => void req.start(true)} />
          </div>
        ))}
      <PreviewDialog
        preview={s.kind === "preview" ? s.preview : null}
        onSend={(skip) => void req.confirm(skip)}
        onCancel={req.reset}
      />
      {/* Line highlights are cleared when an answer goes away. */}
      {s.kind !== "done" && <ClearLines onLines={onLines} />}
    </section>
  );
}

function ClearLines({ onLines }: { onLines: (r: LineRange[]) => void }) {
  useEffect(() => onLines([]), []);
  return null;
}

export function TutorPanel({
  context: c,
  locked,
  onLines,
  onOpenHints,
  onOpenEditorial,
  selection = null,
  debug,
}: {
  context: TutorContext;
  /** A mock interview or kata runs on this problem: the tutor is off (ADR 0020). */
  locked: "interview" | "kata" | null;
  /** Highlight these lines in the editor (empty: none). */
  onLines: (r: LineRange[]) => void;
  /** Open the Hints tab (the nudge limit suggests the next hint). */
  onOpenHints?: () => void;
  /** Open the Editorial tab: the questions about it are asked there. */
  onOpenEditorial?: () => void;
  /** The lines selected in the editor ("Explain this"). */
  selection?: LineRange | null;
  /** The debugger, for an explanation step's "Show in the debugger". */
  debug?: TutorDebug;
}) {
  const { t } = useTranslation();
  const { uiLang, lang } = usePrefs();
  const config = useAiConfig();
  const ready = tutorReady(config.data);
  const enabled = ready && locked === null && c.language !== null;
  const nudges = useAiNudges(c.problemId, enabled);

  const nudgeReq = useTutorRequest(
    useCallback(() => baseRequest("nudge", c, uiLang, lang), [c, uiLang, lang]),
    useCallback((o: AiOutcome) => o.output?.feature === "nudge" && onLines(o.output.output.lines ?? []), [onLines]),
  );
  const whyReq = useTutorRequest(
    useCallback(() => {
      const r = baseRequest("why", c, uiLang, lang);
      if (!r || !failing(c.report)) return null;
      // A Submit's stored submission, or the Run's report (Rust keeps only what may be sent).
      if (c.lastKind === "submit" && c.submissionId !== null) r.submission_id = c.submissionId;
      else r.run = c.report;
      return r;
    }, [c, uiLang, lang]),
    useCallback(
      (o: AiOutcome) => o.output?.feature === "why" && onLines(o.output.output.suspects.map((s) => s.lines)),
      [onLines],
    ),
  );
  // Explain my code, or only the selected lines (the same contract, one step).
  const explainSel = useRef<LineRange | null>(null);
  const explainReq = useTutorRequest(
    useCallback(() => {
      const r = baseRequest("explain", c, uiLang, lang);
      if (r) r.selection = explainSel.current;
      return r;
    }, [c, uiLang, lang]),
  );
  // Review my solution: the Accepted submission's code, beside the profiler's estimate of it.
  const target = useReviewTarget(c, enabled).data ?? null;
  const reviewContext = useMemo(() => (target ? { ...c, code: target.code } : c), [c, target]);
  const buildReview = useCallback(() => {
    if (!target) return null;
    const r = baseRequest("review", reviewContext, uiLang, lang);
    if (!r) return null;
    r.submission_id = target.id;
    r.complexity = c.estimate && c.estimate.code === target.code ? c.estimate.class : null;
    return r;
  }, [target, reviewContext, c.estimate, uiLang, lang]);
  const reviewReq = useTutorRequest(buildReview);
  useLatest("review", reviewContext, enabled && target !== null, reviewReq.show, reviewReq.state.kind === "idle");
  useLatest("nudge", c, enabled, nudgeReq.show, nudgeReq.state.kind === "idle");
  useLatest("explain", c, enabled, explainReq.show, explainReq.state.kind === "idle");
  useLatest("why", c, enabled && failing(c.report), whyReq.show, whyReq.state.kind === "idle");

  const [open, setOpen] = useState<"nudge" | "why" | "explain" | "review">("nudge");
  const n = nudges.data;
  const nudgeLine = useMemo(() => {
    if (!n) return undefined;
    if (n.left > 0) return t("tutor.nudge.left", { count: n.left });
    return n.level < n.hint_tiers ? t("tutor.nudge.noneLeftHint", { tier: n.level + 1 }) : t("tutor.nudge.noneLeft");
  }, [n, t]);

  if (locked)
    return (
      <div className="p-4">
        <TutorLockedNotice why={locked} />
      </div>
    );
  if (config.isLoading) return null;
  if (!ready)
    return (
      <div className="p-4">
        <TutorSetupNotice />
      </div>
    );

  return (
    <div className="grid min-h-full content-start gap-4 p-4 @[700px]:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]" data-testid="tutor-panel">
      <ul className="flex flex-col gap-1.5" aria-label={t("tutor.requests")}>
        {(
          [
            ["nudge", nudgeReq],
            ["why", whyReq],
            ["explain", explainReq],
            ["editorial", null],
            ["review", reviewReq],
          ] as const
        ).map(([id, req]) => (
          <li key={id} className={cn(id === "editorial" && !onOpenEditorial && "hidden")}>
            <button
              type="button"
              aria-pressed={id === "editorial" ? undefined : open === id}
              onClick={() => (id === "editorial" ? onOpenEditorial?.() : setOpen(id))}
              className="flex min-h-[52px] w-full items-center gap-3 rounded-xl px-4 py-1.5 text-left transition-colors hover:bg-accent aria-pressed:bg-accent-soft hc:aria-pressed:ring-2 hc:aria-pressed:ring-ring hc:aria-pressed:ring-inset"
              data-testid={`tutor-pick-${id}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold">{t(`tutor.${id}.title`)}</span>
                <span className="block text-[13px] text-muted-foreground">{t(`tutor.${id}.blurb`)}</span>
              </span>
              {req?.state.kind === "done" && (
                <span className="flex-none text-[13px] text-muted-foreground">{t("tutor.answered")}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <div className="flex min-w-0 flex-col gap-3">
      <FeatureCard
        id="nudge"
        shown={open === "nudge"}
        icon={Lightbulb}
        title={t("tutor.nudge.title")}
        askLabel={t("tutor.nudge.ask")}
        canAsk={enabled && c.code.trim() !== "" && (n === undefined || n.left > 0)}
        why={nudgeLine}
        req={nudgeReq}
        code={c.code}
        onLines={onLines}
        render={(o) =>
          o.output?.feature === "nudge" && (
            <>
              <TutorMarkdown>{o.output.output.nudge}</TutorMarkdown>
              <p className="flex items-start gap-2 text-sm italic">
                <HelpCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>{o.output.output.question}</span>
              </p>
              <LineChips ranges={o.output.output.lines ?? []} onLines={onLines} />
            </>
          )
        }
      />
      {open === "nudge" && n && n.left > 0 && (
        <p className="text-[13px] text-muted-foreground" data-testid="tutor-nudges-left">
          {nudgeLine}
        </p>
      )}
      {open === "nudge" && n && n.left === 0 && n.level < n.hint_tiers && onOpenHints && (
        <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={onOpenHints} data-testid="tutor-open-hints">
          {t("tutor.nudge.openHints")}
        </Button>
      )}
      <FeatureCard
        id="why"
        shown={open === "why"}
        icon={Search}
        title={t("tutor.why.title")}
        askLabel={t("tutor.why.ask")}
        canAsk={enabled && failing(c.report)}
        why={t("tutor.why.needsFailure")}
        req={whyReq}
        code={c.code}
        onLines={onLines}
        render={(o) =>
          o.output?.feature === "why" && (
            <>
              <TutorMarkdown>{o.output.output.explanation}</TutorMarkdown>
              <ul className="space-y-2" aria-label={t("tutor.why.suspects")}>
                {o.output.output.suspects.map((s, i) => (
                  <li key={i} className="space-y-1 rounded-lg bg-card px-3 py-2 text-sm">
                    <LineChips ranges={[s.lines]} onLines={onLines} />
                    <TutorMarkdown>{s.why}</TutorMarkdown>
                  </li>
                ))}
              </ul>
              <p className="flex items-start gap-2 text-sm italic">
                <HelpCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>{o.output.output.question}</span>
              </p>
            </>
          )
        }
      />
      <FeatureCard
        id="explain"
        shown={open === "explain"}
        icon={BookOpen}
        title={t("tutor.explain.title")}
        askLabel={t("tutor.explain.ask")}
        canAsk={enabled && c.code.trim() !== ""}
        onAsk={() => {
          explainSel.current = null;
          void explainReq.start(false);
        }}
        actions={
          <Button
            size="sm"
            variant="secondary"
            disabled={!enabled || selection === null || explainReq.state.kind === "loading" || explainReq.state.kind === "preparing"}
            title={selection === null ? t("tutor.explain.selectionHint") : undefined}
            data-testid="tutor-explain-selection"
            onClick={() => {
              explainSel.current = selection;
              void explainReq.start(false);
            }}
          >
            <TextSelect aria-hidden className="size-4" />
            {selection === null
              ? t("tutor.explain.selectionNone")
              : selection.from === selection.to
                ? t("tutor.explain.selectionLine", { line: selection.from })
                : t("tutor.explain.selection", { lines: `${selection.from}–${selection.to}` })}
          </Button>
        }
        req={explainReq}
        code={c.code}
        onLines={onLines}
        render={(o, stale) =>
          o.output?.feature === "explain" && <ExplainAnswer out={o.output.output} stale={stale} onLines={onLines} debug={debug} />
        }
      />
      <FeatureCard
        id="review"
        shown={open === "review"}
        icon={ClipboardCheck}
        title={t("tutor.review.title")}
        askLabel={t("tutor.review.ask")}
        canAsk={enabled && target !== null}
        why={t("tutor.review.needsAccepted")}
        req={reviewReq}
        code={c.code}
        onLines={onLines}
        render={(o, stale) =>
          o.output?.feature === "review" && (
            <ReviewAnswer
              out={o.output.output}
              responseId={o.response_id}
              stale={stale}
              estimate={target && c.estimate && c.estimate.code === target.code ? c.estimate.class : null}
              build={buildReview}
              onLines={onLines}
            />
          )
        }
      />
      <p className="text-[13px] text-muted-foreground" data-testid="tutor-note">
        {t("tutor.note")}
      </p>
      </div>
    </div>
  );
}
