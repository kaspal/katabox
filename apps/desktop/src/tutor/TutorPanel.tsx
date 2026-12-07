// The results pane's Tutor tab (ADR 0045, plan D-T6): "Give me a nudge" and "Why is this
// failing?". Every request is started by a click and previewed first (unless the user turned the
// preview off). The tutor never changes a verdict: it only reads the last Run or Submit.
import { useCallback, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { HelpCircle, Lightbulb, Loader2, Search, X } from "lucide-react";
import type { AiFeature, AiOutcome, AiRequest, Language, LineRange, Report } from "@/bindings";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { queryKeys, useAiConfig, useAiNudges } from "@/lib/queries";
import { PreviewDialog } from "@/tutor/PreviewDialog";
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
};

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
function useLatest(feature: AiFeature, c: TutorContext, enabled: boolean, show: (o: AiOutcome, code: string) => void, idle: boolean) {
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
function FeatureCard({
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
}: {
  id: AiFeature;
  icon: typeof Lightbulb;
  title: string;
  blurb: string;
  askLabel: string;
  canAsk: boolean;
  /** Why the ask button is off, shown under it. */
  why?: string;
  req: ReturnType<typeof useTutorRequest>;
  code: string;
  onLines: (r: LineRange[]) => void;
  render: (o: AiOutcome) => React.ReactNode;
}) {
  const qc = useQueryClient();
  const s = req.state;
  const busy = s.kind === "loading" || s.kind === "preparing";
  return (
    <section className="space-y-3 rounded-lg border p-3" aria-labelledby={`tutor-${id}-h`} data-testid={`tutor-${id}`}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h3 id={`tutor-${id}-h`} className="flex items-center gap-1.5 text-sm font-semibold">
            <Icon aria-hidden className="size-4" />
            {title}
          </h3>
          <p className="text-xs text-muted-foreground">{blurb}</p>
        </div>
        <Button size="sm" onClick={() => void req.start(false)} disabled={!canAsk || busy} data-testid={`tutor-${id}-ask`}>
          {askLabel}
        </Button>
      </header>
      {why && !canAsk && <p className="text-xs text-muted-foreground">{why}</p>}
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
            {render(s.outcome)}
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
}: {
  context: TutorContext;
  /** A mock interview or kata runs on this problem: the tutor is off (ADR 0020). */
  locked: "interview" | "kata" | null;
  /** Highlight these lines in the editor (empty: none). */
  onLines: (r: LineRange[]) => void;
  /** Open the Hints tab (the nudge limit suggests the next hint). */
  onOpenHints?: () => void;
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
  useLatest("nudge", c, enabled, nudgeReq.show, nudgeReq.state.kind === "idle");
  useLatest("why", c, enabled && failing(c.report), whyReq.show, whyReq.state.kind === "idle");

  const n = nudges.data;
  const nudgeLine = useMemo(() => {
    if (!n) return undefined;
    if (n.left > 0) return t("tutor.nudge.left", { count: n.left });
    return n.level < n.hint_tiers ? t("tutor.nudge.noneLeftHint", { tier: n.level + 1 }) : t("tutor.nudge.noneLeft");
  }, [n, t]);

  if (locked) return <TutorLockedNotice why={locked} />;
  if (config.isLoading) return null;
  if (!ready) return <TutorSetupNotice />;

  return (
    <div className="space-y-3" data-testid="tutor-panel">
      <FeatureCard
        id="nudge"
        icon={Lightbulb}
        title={t("tutor.nudge.title")}
        blurb={t("tutor.nudge.blurb")}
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
      {n && n.left > 0 && (
        <p className="text-xs text-muted-foreground" data-testid="tutor-nudges-left">
          {nudgeLine}
        </p>
      )}
      {n && n.left === 0 && n.level < n.hint_tiers && onOpenHints && (
        <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={onOpenHints} data-testid="tutor-open-hints">
          {t("tutor.nudge.openHints")}
        </Button>
      )}
      <FeatureCard
        id="why"
        icon={Search}
        title={t("tutor.why.title")}
        blurb={t("tutor.why.blurb")}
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
                  <li key={i} className="space-y-1 rounded-md bg-muted/40 p-2 text-sm">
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
      <p className="text-xs text-muted-foreground" data-testid="tutor-note">
        {t("tutor.note")}
      </p>
    </div>
  );
}
