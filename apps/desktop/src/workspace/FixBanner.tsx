// Fix the bug (expansion M6, ADR 0035): the editor of a fix problem starts from buggy
// code. The banner says so, and resets the editor to that code on request.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Bug, RotateCcw } from "lucide-react";
import type { Language, ProblemView } from "@/bindings";
import { Button } from "@/components/ui/button";
import { SlimBar } from "@/workspace/layout/SlimBar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function FixBanner({
  problem,
  language,
  onReset,
}: {
  problem: ProblemView;
  language: Language;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState(false);
  if (!problem.fix) return null;
  const buggy = problem.fix_languages.includes(language);
  return (
    <SlimBar
      role="status"
      data-testid="fix-banner"
      icon={<Bug />}
      actions={
        buggy && (
          <Button size="sm" variant="secondary" onClick={() => setConfirm(true)}>
            <RotateCcw aria-hidden />
            {t("fix.reset")}
          </Button>
        )
      }
    >
      {buggy ? t("fix.banner") : t("fix.noBuggy")}
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("fix.resetTitle")}</DialogTitle>
            <DialogDescription>{t("fix.resetBody")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>
              {t("fix.cancel")}
            </Button>
            <Button
              data-testid="fix-reset-confirm"
              onClick={() => {
                setConfirm(false);
                onReset();
              }}
            >
              {t("fix.reset")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SlimBar>
  );
}
