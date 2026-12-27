// The set-up of a mock interview (ADR 0020, 0052), on the Practice page and the Interview
// page: time, level, one or more languages, and who asks.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Play } from "lucide-react";
import type { Language } from "@/bindings";
import { Segmented } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { useInvalidateInterview } from "@/lib/modes";
import { usePrefs } from "@/lib/prefs";
import { useAiConfig } from "@/lib/queries";
import { JUDGE_LANGUAGES } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { tutorReady } from "@/tutor/useTutorRequest";

const DURATIONS = ["30", "45", "60"] as const;
const MIXES = ["easy+easy", "easy+medium", "medium+medium", "medium+hard", "hard+hard"] as const;

const ROW = "grid items-center gap-x-2.5 gap-y-1.5 @[440px]:grid-cols-[92px_minmax(0,1fr)]";

export function InterviewSetup({ onError, note }: { onError: (e: unknown) => void; /** Beside Start. */ note?: React.ReactNode }) {
  const { t } = useTranslation();
  const { lang, uiLang } = usePrefs();
  const aiReady = tutorReady(useAiConfig().data);
  const invalidate = useInvalidateInterview();
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]>("45");
  const [mix, setMix] = useState<string>("easy+medium");
  const [languages, setLanguages] = useState<Language[]>(["python"]);
  const [busy, setBusy] = useState(false);
  // Classic is the default; the AI interviewer is offered only when the tutor is set up.
  const [interviewer, setInterviewer] = useState<"classic" | "ai">("classic");

  const start = async () => {
    setBusy(true);
    onError(null);
    try {
      await api.startInterview({ duration_min: Number(duration), mix, languages }, lang);
      // Attaching makes no request; "Begin" in the workspace sends the first turn. If it
      // fails, the session runs as a classic one.
      if (interviewer === "ai" && aiReady) {
        try {
          await api.aiInterviewAttach(uiLang);
        } catch (e) {
          onError(e);
        }
      }
      invalidate();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="@container flex flex-1 flex-col gap-3" data-testid="interview-setup">
      <div className={ROW}>
        <span className="text-muted-foreground">{t("practice.interview.duration")}</span>
        <Segmented wide label={t("practice.interview.duration")} value={duration} onChange={setDuration} options={DURATIONS.map((d) => ({ value: d, label: t("practice.interview.minutes", { count: Number(d) }) }))} />
      </div>
      <div className={ROW}>
        <span className="text-muted-foreground">{t("practice.interview.mix")}</span>
        <Select value={mix} onValueChange={setMix}>
          <SelectTrigger className="w-full bg-accent data-[size=default]:h-[42px]" aria-label={t("practice.interview.mix")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MIXES.map((m) => (
              <SelectItem key={m} value={m}>
                {t(`practice.interview.mixes.${m}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className={ROW}>
        <span className="text-muted-foreground" id="interview-languages">
          {t("practice.interview.languages")}
        </span>
        {/* One or more. */}
        <div role="group" aria-labelledby="interview-languages" className="flex flex-wrap gap-1.5">
          {JUDGE_LANGUAGES.map((l) => {
            const on = languages.includes(l);
            return (
              <button
                key={l}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => setLanguages((cur) => (on ? cur.filter((x) => x !== l) : [...cur, l]))}
                className={cn(
                  "inline-flex h-[42px] flex-auto items-center justify-center gap-1.5 rounded-[13px] border border-card-line px-2.5 text-sm font-semibold whitespace-nowrap transition-colors",
                  on ? "bg-pick text-pick-foreground" : "bg-accent hover:bg-chip",
                )}
              >
                {on && <Check aria-hidden className="size-4" />}
                {t(`languages.${l}`)}
              </button>
            );
          })}
        </div>
      </div>
      {aiReady && (
        <div className={ROW}>
          <span className="text-muted-foreground">{t("interviewer.choose")}</span>
          <Segmented
            wide
            label={t("interviewer.choose")}
            value={interviewer}
            onChange={setInterviewer}
            data-testid="interviewer-choice"
            options={[
              { value: "classic", label: t("interviewer.classic") },
              { value: "ai", label: t("interviewer.label") },
            ]}
          />
          {interviewer === "ai" && <p className="text-[13px] text-muted-foreground @[440px]:col-start-2">{t("interviewer.setupNote")}</p>}
        </div>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-2">
        <Button size="lg" className="h-[50px] px-6" onClick={() => void start()} disabled={busy || languages.length === 0}>
          <Play aria-hidden />
          {t("practice.interview.start", { count: Number(duration) })}
        </Button>
        {languages.length === 0 ? <span className="text-verdict-error">{t("practice.interview.noLanguage")}</span> : note}
      </div>
    </div>
  );
}
