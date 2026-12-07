// "Explain the editorial" (ADR 0045, AI-3): under an unlocked editorial only. The learner picks
// a part (a paragraph, or the whole editorial) and asks a question; the answer may show code.
// Rust refuses it before the unlock (ai_locked_until_unlock) whatever the UI does.
import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MessageCircleQuestion } from "lucide-react";
import type { LineRange } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePrefs } from "@/lib/prefs";
import { useAiConfig } from "@/lib/queries";
import { TutorMarkdown } from "@/tutor/parts";
import { baseRequest, FeatureCard, type TutorContext } from "@/tutor/TutorPanel";
import { tutorReady, useTutorRequest } from "@/tutor/useTutorRequest";

/** Rust's cap on a question (`MAX_QUESTION`), the quoted part included. */
export const MAX_QUESTION = 1000;
const WHOLE = "__whole";
const AREA =
  "w-full rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none";

/** The editorial's paragraphs a question can be about: prose blocks, not code or headings. */
export function editorialParts(text: string): string[] {
  const parts: string[] = [];
  let fence = false;
  for (const block of text.split(/\n\s*\n/)) {
    const b = block.trim();
    const fences = (b.match(/^```/gm) ?? []).length;
    const inside = fence;
    if (fences % 2 === 1) fence = !fence;
    if (!b || inside || b.startsWith("```") || b.startsWith("#") || b.startsWith("$$")) continue;
    parts.push(b.replace(/\s+/g, " "));
  }
  return parts;
}

/** The question Rust receives: the quoted part (shortened to fit), then the learner's words. */
export function editorialQuestion(part: string | null, question: string): string {
  const q = question.trim();
  if (!part) return q;
  const room = MAX_QUESTION - q.length - 40;
  if (room < 40) return q;
  const quote = part.length > room ? `${part.slice(0, room - 1)}…` : part;
  return `About this part: "${quote}"\n\n${q}`;
}

export function EditorialAsk({
  context: c,
  text,
  onLines = () => {},
}: {
  context: TutorContext;
  /** The editorial's Markdown, as shown. */
  text: string;
  onLines?: (r: LineRange[]) => void;
}) {
  const { t } = useTranslation();
  const { uiLang, lang } = usePrefs();
  const config = useAiConfig();
  const parts = useMemo(() => editorialParts(text), [text]);
  const [part, setPart] = useState(WHOLE);
  const [question, setQuestion] = useState("");
  const sent = useRef("");
  const req = useTutorRequest(
    useCallback(() => {
      const r = baseRequest("explain_editorial", c, uiLang, lang);
      if (r) r.question = sent.current;
      return r;
    }, [c, uiLang, lang]),
  );
  if (!tutorReady(config.data) || c.language === null) return null;
  const chosen = part === WHOLE ? null : (parts[Number(part)] ?? null);
  const full = editorialQuestion(chosen, question);
  const busy = req.state.kind === "loading" || req.state.kind === "preparing";
  const ok = question.trim() !== "" && full.length <= MAX_QUESTION;
  return (
    <FeatureCard
      id="explain_editorial"
      icon={MessageCircleQuestion}
      title={t("tutor.editorial.title")}
      blurb={t("tutor.editorial.blurb")}
      canAsk={ok}
      req={req}
      code={c.code}
      onLines={onLines}
      render={(o) => o.output?.feature === "explain_editorial" && <TutorMarkdown>{o.output.output.answer}</TutorMarkdown>}
    >
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok || busy) return;
          sent.current = full;
          void req.start(false);
        }}
      >
        {parts.length > 0 && (
          <div className="space-y-1">
            <label htmlFor="tutor-editorial-part" className="text-xs font-medium">
              {t("tutor.editorial.part")}
            </label>
            <Select value={part} onValueChange={setPart}>
              <SelectTrigger id="tutor-editorial-part" className="w-full" aria-label={t("tutor.editorial.part")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={WHOLE}>{t("tutor.editorial.whole")}</SelectItem>
                {parts.map((p, i) => (
                  <SelectItem key={i} value={String(i)}>
                    {p.length > 70 ? `${p.slice(0, 69)}…` : p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="space-y-1">
          <label htmlFor="tutor-editorial-question" className="text-xs font-medium">
            {t("tutor.editorial.question")}
          </label>
          <textarea
            className={AREA}
            id="tutor-editorial-question"
            value={question}
            maxLength={MAX_QUESTION}
            rows={2}
            placeholder={t("tutor.editorial.placeholder")}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </div>
        <Button type="submit" size="sm" disabled={!ok || busy} data-testid="tutor-explain_editorial-ask">
          {t("tutor.editorial.ask")}
        </Button>
      </form>
    </FeatureCard>
  );
}
