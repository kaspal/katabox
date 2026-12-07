// Exactly what would be sent, before anything is (ADR 0045): the endpoint, the model, the token
// and cost estimates and the whole JSON body. The key goes in a header and is never shown.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyRound, LockOpen, Send } from "lucide-react";
import type { AiPreview } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** The body, pretty-printed when it parses (it always should: Rust built it). */
function pretty(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

export function PreviewDialog({
  preview,
  onSend,
  onCancel,
}: {
  preview: AiPreview | null;
  onSend: (skipNext: boolean) => void;
  onCancel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [skip, setSkip] = useState(false);
  const n = new Intl.NumberFormat(i18n.language);
  const usd = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 4 });
  return (
    <Dialog open={!!preview} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl" data-testid="tutor-preview">
        {preview && (
          <>
            <DialogHeader>
              <DialogTitle>{t("tutor.preview.title")}</DialogTitle>
              <DialogDescription>{t("tutor.preview.intro")}</DialogDescription>
            </DialogHeader>
            <dl className="grid grid-cols-[9rem_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">{t("tutor.preview.endpoint")}</dt>
              <dd className="break-all font-mono text-xs" data-testid="tutor-preview-endpoint">
                POST {preview.endpoint}
              </dd>
              <dt className="text-muted-foreground">{t("tutor.preview.model")}</dt>
              <dd className="font-mono text-xs">{preview.model}</dd>
              <dt className="text-muted-foreground">{t("tutor.preview.size")}</dt>
              <dd data-testid="tutor-preview-tokens">
                {t("tutor.preview.tokens", {
                  input: n.format(preview.est_input_tokens),
                  output: n.format(preview.max_output_tokens),
                })}
              </dd>
              {preview.est_cost_usd !== null && (
                <>
                  <dt className="text-muted-foreground">{t("tutor.preview.cost")}</dt>
                  <dd data-testid="tutor-preview-cost">{t("tutor.preview.costValue", { cost: usd.format(preview.est_cost_usd) })}</dd>
                </>
              )}
            </dl>
            <ul className="space-y-1 text-sm text-muted-foreground">
              <li>{t("tutor.preview.whatGoes")}</li>
              {preview.unlocked && (
                <li className="flex items-center gap-2" data-testid="tutor-preview-unlocked">
                  <LockOpen aria-hidden className="size-4 shrink-0" />
                  {t("tutor.preview.unlocked")}
                </li>
              )}
              {/* The development fake has no key to send. */}
              {preview.provider !== "fake" && (
                <li className="flex items-center gap-2">
                  <KeyRound aria-hidden className="size-4 shrink-0" />
                  {t("tutor.preview.keyNote")}
                </li>
              )}
            </ul>
            {preview.cached && <p className="text-sm">{t("tutor.preview.cached")}</p>}
            <pre
              className="max-h-[40vh] overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted/50 p-3 font-mono text-[11px] leading-snug"
              data-testid="tutor-preview-body"
              tabIndex={0}
              aria-label={t("tutor.preview.body")}
            >
              {pretty(preview.body)}
            </pre>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} />
              {t("tutor.preview.skip")}
            </label>
            <DialogFooter>
              <Button variant="outline" onClick={onCancel}>
                {t("tutor.cancel")}
              </Button>
              <Button className="gap-2" onClick={() => onSend(skip)} data-testid="tutor-preview-send">
                <Send aria-hidden className="size-4" />
                {t("tutor.preview.send")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
