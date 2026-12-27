// The pieces every tutor answer shares (ADR 0045): AI text as untrusted Markdown, the setup and
// locked notices, an error with its next step, line chips, the held-back notice with "Show
// anyway", and the answer's foot (model, tokens, "Ask again"; never a score).
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Crosshair, EyeOff, Lock, RefreshCw, Settings2, Sparkles } from "lucide-react";
import type { AiOutcome, LineRange } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Markdown } from "@/workspace/problem/Markdown";

/** AI text: Markdown as an imported pack's (no raw HTML, inert links, no trusted KaTeX). */
export function TutorMarkdown({ children }: { children: string }) {
  return <Markdown text={children} trust="pack" />;
}

/** The tutor is off: what it is, that it's optional, and where to turn it on. */
export function TutorSetupNotice() {
  const { t } = useTranslation();
  return (
    <section className="flex items-start gap-3 rounded-xl border border-dashed border-input p-3 text-sm" data-testid="tutor-setup">
      <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="space-y-2">
        <p>{t("tutor.setup.text")}</p>
        <Button asChild variant="secondary" size="sm" className="gap-2">
          <Link to="/settings" search={{ section: "tutor" }}>
            <Settings2 aria-hidden className="size-4" />
            {t("tutor.setup.open")}
          </Link>
        </Button>
      </div>
    </section>
  );
}

/** Locked while a mock interview or a kata runs on this problem. */
export function TutorLockedNotice({ why }: { why: "interview" | "kata" }) {
  const { t } = useTranslation();
  return (
    <section className="flex items-start gap-3 rounded-xl border border-card-line bg-accent px-4 py-3 text-sm" data-testid="tutor-locked">
      <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <p>{t(why === "interview" ? "tutor.locked.interview" : "tutor.locked.kata")}</p>
    </section>
  );
}

const SETTINGS_CODES = new Set([
  "ai_not_configured",
  "ai_no_key",
  "ai_bad_key",
  "ai_bad_request",
  "ai_url_not_allowed",
  "ai_keychain",
]);

/** A failed request: the message, the next step and the button that takes it. */
export function TutorError({ code, message, onRetry }: { code: string; message: string; onRetry?: () => void }) {
  const { t, i18n } = useTranslation();
  const key = `errors.${code}`;
  const text = i18n.exists(key) ? t(key as "errors.generic") : message;
  const seconds = code === "ai_rate_limited" && /^\d+$/.test(message) ? Number(message) : null;
  const retry = onRetry && !SETTINGS_CODES.has(code) && code !== "ai_nudge_limit" && !code.startsWith("locked_");
  return (
    <section
      role="alert"
      className="space-y-2 rounded-md border border-destructive/40 p-3 text-sm"
      data-testid="tutor-error"
      data-code={code}
    >
      <p className="flex items-start gap-2">
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
        <span>{text}</span>
      </p>
      {seconds !== null && <p className="text-muted-foreground">{t("tutor.retryIn", { count: seconds })}</p>}
      {code === "ai_invalid_output" && <p className="text-muted-foreground">{t("tutor.strongerModel")}</p>}
      <div className="flex flex-wrap gap-2">
        {SETTINGS_CODES.has(code) && (
          <Button asChild variant="secondary" size="sm" className="gap-2">
            <Link to="/settings" search={{ section: "tutor" }}>
              <Settings2 aria-hidden className="size-4" />
              {t("tutor.openSettings")}
            </Link>
          </Button>
        )}
        {retry && (
          <Button variant="secondary" size="sm" className="gap-2" onClick={onRetry}>
            <RefreshCw aria-hidden className="size-4" />
            {t("tutor.retry")}
          </Button>
        )}
      </div>
    </section>
  );
}

const rangeText = (r: LineRange) => (r.from === r.to ? String(r.from) : `${r.from}–${r.to}`);

/** A chip per line range: a click highlights those lines in the editor. */
export function LineChips({ ranges, onLines }: { ranges: LineRange[]; onLines: (r: LineRange[]) => void }) {
  const { t } = useTranslation();
  if (ranges.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid="tutor-lines">
      {ranges.map((r) => (
        <button
          key={`${r.from}-${r.to}`}
          type="button"
          onClick={() => onLines([r])}
          className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-xs hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
          aria-label={r.from === r.to ? t("tutor.showLine", { line: r.from }) : t("tutor.showLines", { lines: rangeText(r) })}
        >
          <Crosshair aria-hidden className="size-3" />
          {r.from === r.to ? t("tutor.line", { line: r.from }) : t("tutor.lines", { lines: rangeText(r) })}
        </button>
      ))}
    </div>
  );
}

/** The spoiler filter held the answer back: say why, and offer "Show anyway" behind a confirm. */
export function HeldBack({ outcome, onShow }: { outcome: AiOutcome; onShow: () => Promise<void> }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <section className="space-y-2 rounded-xl border border-dashed border-input p-3 text-sm" data-testid="tutor-held" data-cut={outcome.filtered ?? ""}>
      <p className="flex items-start gap-2">
        <EyeOff aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <span>{t(outcome.filtered === "similar" ? "tutor.held.similar" : "tutor.held.codeBlock")}</span>
      </p>
      <p className="text-muted-foreground">{t("tutor.held.next")}</p>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)} data-testid="tutor-show-anyway">
        {t("tutor.held.show")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md" data-testid="tutor-show-confirm">
          <DialogHeader>
            <DialogTitle>{t("tutor.held.confirmTitle")}</DialogTitle>
            <DialogDescription>{t("tutor.held.confirmText")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {t("tutor.cancel")}
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void onShow().finally(() => {
                  setBusy(false);
                  setOpen(false);
                });
              }}
              data-testid="tutor-show-confirm-yes"
            >
              {t("tutor.held.confirmShow")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** The foot of an answer: the model and tokens it took, cached or not, and "Ask again". */
export function TutorFooter({ outcome, stale, onAgain }: { outcome: AiOutcome; stale: boolean; onAgain: () => void }) {
  const { t, i18n } = useTranslation();
  const n = new Intl.NumberFormat(i18n.language);
  const usd = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 4 });
  return (
    <footer className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs text-muted-foreground" data-testid="tutor-footer">
      <span>
        {t("tutor.usage", { model: outcome.model, input: n.format(outcome.input_tokens), output: n.format(outcome.output_tokens) })}
        {outcome.cost_usd !== null && ` · ${usd.format(outcome.cost_usd)}`}
        {outcome.cached && ` · ${t("tutor.cached")}`}
        {stale && (
          <strong className="ml-1 font-semibold text-foreground" data-testid="tutor-stale">
            · {t("tutor.stale")}
          </strong>
        )}
      </span>
      <Button variant="secondary" size="sm" className="gap-1.5" onClick={onAgain}>
        <RefreshCw aria-hidden className="size-3.5" />
        {t("tutor.again")}
      </Button>
    </footer>
  );
}
