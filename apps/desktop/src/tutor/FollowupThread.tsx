// One "What if…" question of a review (ADR 0045, AI-4, from Arch's A9): a short thread of at
// most three exchanges (six turns) about the reviewed code only. Arch D15: once the code changes,
// the review is stale and the thread can't take more questions (Rust refuses them too).
// A follow-up resends the review's payload, already shown in its preview, plus the typed question.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageCircleQuestion, Send, X } from "lucide-react";
import type { AiRequest, AiTurn, LineRange } from "@/bindings";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/queries";
import { LineChips, TutorError, TutorMarkdown } from "@/tutor/parts";
import { errorState, newRequestId, type TutorState } from "@/tutor/useTutorRequest";

/** Six turns: three questions and their answers (Rust refuses a seventh). */
export const THREAD_TURNS = 6;
const MAX_QUESTION = 1000;

export function FollowupThread({
  responseId,
  question,
  text,
  build,
  stale,
  onLines,
}: {
  responseId: number;
  /** Which of the review's follow-ups (0–2). */
  question: number;
  text: string;
  /** The review's request (the reviewed submission's code). */
  build: () => AiRequest | null;
  stale: boolean;
  onLines: (r: LineRange[]) => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [state, setState] = useState<TutorState>({ kind: "idle" });
  const key = queryKeys.aiThread(responseId, question);
  const thread = useQuery({ queryKey: key, queryFn: () => api.aiThread(responseId, question), enabled: open });
  const turns = thread.data ?? [];
  const full = turns.length + 2 > THREAD_TURNS;
  const panel = `tutor-followup-${responseId}-${question}`;

  const ask = async () => {
    const request = build();
    const q = draft.trim();
    if (!request || !q) return;
    const id = newRequestId();
    setState({ kind: "loading", id });
    try {
      const answer = await api.aiFollowup({ response_id: responseId, question, text: q, request }, id);
      const asked: AiTurn = { ai: false, text: q, lines: [], created_at: Date.now() };
      qc.setQueryData<AiTurn[]>(key, (old) => [...(old ?? []), asked, answer]);
      void qc.invalidateQueries({ queryKey: queryKeys.aiUsage });
      setDraft("");
      setState({ kind: "idle" });
      if (answer.lines.length > 0) onLines(answer.lines);
    } catch (e) {
      const s = errorState(e);
      setState(s.kind === "error" && s.code === "ai_cancelled" ? { kind: "idle" } : s);
    }
  };

  return (
    <li className="space-y-2 rounded-lg border border-card-line px-3 py-2" data-testid="tutor-followup">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm">{text}</p>
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 gap-1.5"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={panel}
        >
          <MessageCircleQuestion aria-hidden className="size-4" />
          {open ? t("tutor.followup.hide") : t("tutor.followup.open")}
        </Button>
      </div>
      {open && (
        <div id={panel} className="space-y-2 border-t pt-2">
          {turns.length > 0 && (
            <ol className="space-y-2" data-testid="tutor-thread">
              {turns.map((turn, i) => (
                <li
                  key={i}
                  className={turn.ai ? "space-y-1 rounded-lg bg-card px-3 py-2 text-sm" : "text-sm font-medium"}
                  data-role={turn.ai ? "ai" : "user"}
                >
                  <span className="sr-only">{turn.ai ? t("tutor.followup.ai") : t("tutor.followup.you")}</span>
                  {turn.ai ? <TutorMarkdown>{turn.text}</TutorMarkdown> : <p className="whitespace-pre-wrap">{turn.text}</p>}
                  {turn.ai && turn.lines.length > 0 && <LineChips ranges={turn.lines} onLines={onLines} />}
                </li>
              ))}
            </ol>
          )}
          {state.kind === "error" && <TutorError code={state.code} message={state.message} onRetry={() => void ask()} />}
          {full ? (
            <p className="text-sm text-muted-foreground" data-testid="tutor-thread-full">
              {t("tutor.followup.full")}
            </p>
          ) : stale ? (
            <p className="text-sm text-muted-foreground" data-testid="tutor-thread-stale">
              {t("tutor.followup.stale")}
            </p>
          ) : state.kind === "loading" ? (
            <div className="flex items-center gap-2 text-sm" aria-live="polite">
              <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
              {t("tutor.thinking")}
              <Button variant="ghost" size="sm" className="gap-1" onClick={() => void api.aiCancel(state.id)}>
                <X aria-hidden className="size-4" />
                {t("tutor.cancel")}
              </Button>
            </div>
          ) : (
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void ask();
              }}
            >
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, MAX_QUESTION))}
                rows={2}
                className="min-h-[2.5rem] flex-1 resize-y rounded-md border bg-card px-2 py-1 text-sm"
                aria-label={t("tutor.followup.label")}
                placeholder={t("tutor.followup.placeholder")}
              />
              <Button type="submit" size="sm" className="gap-1.5" disabled={!draft.trim()}>
                <Send aria-hidden className="size-4" />
                {t("tutor.followup.ask")}
              </Button>
            </form>
          )}
        </div>
      )}
    </li>
  );
}
