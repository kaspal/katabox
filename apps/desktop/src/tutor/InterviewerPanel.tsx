// The AI interviewer, docked in the results pane's tab during an AI interview (ADR 0048).
// The clock leads: the phase comes from Rust, and "Move on" only moves forward. Every turn sends
// the full current code. "Begin" is the consent; it shows the preview first unless previews are
// off. The interviewer can only point at lines; the session's one Submit lives here.
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { FastForward, Loader2, MessageSquare, Play, Send, ShieldAlert, X } from "lucide-react";
import type { AiConfig, AiInterviewTurnRequest, AiInterviewView, AiPreview, Language, LineRange, Report } from "@/bindings";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { formatClock } from "@/lib/modes";
import { queryKeys } from "@/lib/queries";
import { useRemaining } from "@/practice/interview";
import { PreviewDialog } from "@/tutor/PreviewDialog";
import { LineChips, TutorError, TutorMarkdown } from "@/tutor/parts";
import { errorState, newRequestId } from "@/tutor/useTutorRequest";

/** At most 40 interviewer turns per problem (Rust refuses more). */
export const INTERVIEW_TURNS = 40;
const MAX_ANSWER = 1000;

export type InterviewerContext = {
  problemId: string;
  language: Language | null;
  scriptMode: boolean;
  code: string;
  report: Report | null;
  lastKind: "run" | "submit" | null;
  submissionId: number | null;
};

type State =
  | { kind: "idle" }
  | { kind: "preparing" }
  | { kind: "preview"; preview: AiPreview; text: string | null }
  | { kind: "loading"; id: number }
  | { kind: "error"; code: string; message: string };

export function InterviewerPanel({
  view,
  context,
  titles,
  onLines,
  onSubmit,
  submitDisabled,
}: {
  view: AiInterviewView;
  context: InterviewerContext;
  /** Problem id → title, for "the interviewer is on …". */
  titles: Map<string, string>;
  onLines: (r: LineRange[]) => void;
  /** The session's Submit (the toolbar's is hidden). */
  onSubmit: () => void;
  submitDisabled: boolean;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { uiLang, lang } = usePrefs();
  const [draft, setDraft] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const [held, setHeld] = useState(false);
  const index = view.problems.findIndex((p) => p.problem_id === context.problemId);
  const problem = index >= 0 ? view.problems[index] : null;
  const current = index === view.current;
  const phaseLeft = useRemaining(problem && current ? problem.phase_ends_at : null);
  const turns = view.turns.filter((x) => x.problem_id === context.problemId);
  const began = turns.length > 0;
  const full = (problem?.turns_used ?? 0) >= INTERVIEW_TURNS;
  const busy = state.kind === "loading" || state.kind === "preparing";
  const done = turns.some((x) => x.ai && x.done);

  // The newest highlight shows in the editor; none when the interviewer moves on.
  const lastAi = [...turns].reverse().find((x) => x.ai);
  useEffect(() => {
    onLines(lastAi?.highlight ?? []);
  }, [lastAi?.n]);
  // A phase boundary passed: ask Rust for the new phase.
  useEffect(() => {
    if (phaseLeft === 0) void qc.invalidateQueries({ queryKey: queryKeys.aiInterview });
  }, [phaseLeft === 0]);

  const build = (text: string | null): AiInterviewTurnRequest | null => {
    if (!context.language) return null;
    const submitted = context.lastKind === "submit" && context.submissionId !== null;
    return {
      problem_id: context.problemId,
      language: context.language,
      script_mode: context.scriptMode && context.language === "typescript",
      code: context.code,
      lang: uiLang,
      content_lang: lang,
      text,
      submission_id: submitted ? context.submissionId : null,
      run: !submitted && context.lastKind === "run" ? context.report : null,
    };
  };

  const send = async (text: string | null) => {
    const request = build(text);
    if (!request) return;
    const id = newRequestId();
    setState({ kind: "loading", id });
    try {
      const o = await api.aiInterviewTurn(request, id);
      qc.setQueryData(queryKeys.aiInterview, o.view);
      void qc.invalidateQueries({ queryKey: queryKeys.aiUsage });
      setHeld(o.held !== null);
      setDraft("");
      setState({ kind: "idle" });
    } catch (e) {
      const s = errorState(e);
      setState(s.code !== "ai_cancelled" ? s : { kind: "idle" });
    }
  };

  /** "Begin" honours the preview switch; later turns go straight out (Begin was the consent). */
  const begin = async () => {
    const request = build(null);
    if (!request) return;
    const config: AiConfig =
      qc.getQueryData<AiConfig>(queryKeys.aiConfig) ?? (await qc.fetchQuery({ queryKey: queryKeys.aiConfig, queryFn: api.aiConfig }));
    if (config.preview_skip) return send(null);
    setState({ kind: "preparing" });
    try {
      setState({ kind: "preview", preview: await api.aiInterviewPreview(request), text: null });
    } catch (e) {
      setState(errorState(e));
    }
  };

  const confirm = async (skipNext: boolean) => {
    if (state.kind !== "preview") return;
    if (skipNext) {
      const c = qc.getQueryData<AiConfig>(queryKeys.aiConfig);
      if (c) {
        const saved = await api.setAiConfig({
          provider: c.provider,
          model: c.model,
          base_url: c.base_url,
          connect_timeout_s: c.connect_timeout_s,
          total_timeout_s: c.total_timeout_s,
          preview_skip: true,
        });
        qc.setQueryData(queryKeys.aiConfig, saved);
      }
    }
    await send(state.text);
  };

  const moveOn = async () => {
    try {
      qc.setQueryData(queryKeys.aiInterview, await api.aiInterviewMoveOn());
      setHeld(false);
    } catch (e) {
      setState(errorState(e));
    }
  };

  if (!problem) return null;
  const currentId = view.problems[view.current]?.problem_id;
  const lastPhase = problem.phase === "complexity";
  const lastProblem = view.current + 1 >= view.problems.length;

  return (
    <section className="flex h-full min-h-0 flex-col gap-3 p-3" aria-labelledby="interviewer-h" data-testid="interviewer">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 id="interviewer-h" className="flex items-center gap-1.5 text-sm font-semibold">
            <MessageSquare aria-hidden className="size-4" />
            {t("interviewer.title", { n: index + 1, total: view.problems.length })}
          </h3>
          {current && (
            <p className="text-xs text-muted-foreground" data-testid="interviewer-phase" aria-live="polite">
              {t("interviewer.phase", {
                phase: t(`interviewer.phases.${problem.phase}`),
                time: formatClock(phaseLeft ?? 0),
              })}
              {" · "}
              {t("interviewer.turns", { used: problem.turns_used, total: INTERVIEW_TURNS })}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {current && began && !(lastPhase && lastProblem) && (
            <Button variant="secondary" size="sm" className="gap-1.5" onClick={() => void moveOn()} disabled={busy} data-testid="interviewer-move-on">
              <FastForward aria-hidden className="size-4" />
              {lastPhase ? t("interviewer.nextProblem") : t("interviewer.moveOn")}
            </Button>
          )}
          <Button size="sm" className="gap-1.5" onClick={onSubmit} disabled={submitDisabled} data-testid="interviewer-submit">
            <Send aria-hidden className="size-4" />
            {t("interviewer.submit")}
          </Button>
        </div>
      </header>

      {!current && currentId && (
        <p className="rounded-lg border border-card-line px-3 py-2 text-sm" role="note" data-testid="interviewer-elsewhere">
          {t("interviewer.elsewhere")}{" "}
          <Link to="/problems/$problemId" params={{ problemId: currentId }} className="underline underline-offset-2">
            {titles.get(currentId) ?? currentId}
          </Link>
        </p>
      )}

      <ol className="min-h-0 flex-1 space-y-2 overflow-y-auto" aria-label={t("interviewer.transcript")} data-testid="interviewer-transcript">
        {turns.map((turn) => (
          <li
            key={turn.n}
            className={turn.ai ? "space-y-1 rounded-lg bg-card px-3 py-2 text-sm" : "ml-8 rounded-lg border border-card-line px-3 py-2 text-sm"}
            data-role={turn.ai ? "ai" : "user"}
          >
            <span className="block text-xs font-medium text-muted-foreground">
              {turn.ai ? t("interviewer.ai") : t("interviewer.you")}
            </span>
            {turn.ai ? <TutorMarkdown>{turn.text}</TutorMarkdown> : <p className="whitespace-pre-wrap">{turn.text}</p>}
            {turn.ai && turn.highlight.length > 0 && <LineChips ranges={turn.highlight} onLines={onLines} />}
          </li>
        ))}
      </ol>

      {held && (
        <p className="flex items-start gap-2 rounded-lg border border-card-line px-3 py-2 text-sm" role="status" data-testid="interviewer-held">
          <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t("interviewer.held")}
        </p>
      )}
      {state.kind === "error" && <TutorError code={state.code} message={state.message} />}
      {busy && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite" data-testid="interviewer-loading">
          <Loader2 aria-hidden className="size-4 animate-spin" />
          {state.kind === "preparing" ? t("tutor.preparing") : t("interviewer.thinking")}
          {state.kind === "loading" && (
            <Button variant="ghost" size="sm" className="gap-1" onClick={() => void api.aiCancel(state.id)}>
              <X aria-hidden className="size-3.5" />
              {t("tutor.cancel")}
            </Button>
          )}
        </div>
      )}

      {current && !began && (
        <div className="space-y-2 rounded-xl border border-card-line bg-accent px-4 py-3 text-sm">
          <p>{t("interviewer.beginIntro")}</p>
          <Button size="sm" className="gap-1.5" onClick={() => void begin()} disabled={busy || !context.language} data-testid="interviewer-begin">
            <Play aria-hidden className="size-4" />
            {t("interviewer.begin")}
          </Button>
        </div>
      )}

      {current && began && (
        full ? (
          <p className="text-sm text-muted-foreground" data-testid="interviewer-full">{t("interviewer.full")}</p>
        ) : (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim()) void send(draft.trim());
            }}
          >
            {done && <p className="text-xs text-muted-foreground">{t("interviewer.doneHint")}</p>}
            <label htmlFor="interviewer-answer" className="sr-only">{t("interviewer.answer")}</label>
            <textarea
              id="interviewer-answer"
              className="min-h-16 w-full resize-y rounded-lg border border-input bg-card p-2 text-sm"
              value={draft}
              maxLength={MAX_ANSWER}
              placeholder={t("interviewer.placeholder")}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && draft.trim()) {
                  e.preventDefault();
                  void send(draft.trim());
                }
              }}
              disabled={busy}
              data-testid="interviewer-input"
            />
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => void send(null)} disabled={busy} data-testid="interviewer-continue">
                {t("interviewer.continue")}
              </Button>
              <Button type="submit" size="sm" className="gap-1.5" disabled={busy || !draft.trim()} data-testid="interviewer-send">
                <Send aria-hidden className="size-4" />
                {t("interviewer.send")}
              </Button>
            </div>
          </form>
        )
      )}

      <PreviewDialog
        preview={state.kind === "preview" ? state.preview : null}
        onSend={(skip) => void confirm(skip)}
        onCancel={() => setState({ kind: "idle" })}
      />
    </section>
  );
}
