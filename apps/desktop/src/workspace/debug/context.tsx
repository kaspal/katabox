// "Debug this case" (ADR 0022): the workspace provides how to start a debug session on
// a test; test cards and the first-failure view use it without prop drilling.
import { createContext, useContext } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { CustomInput } from "@/lib/api";
import { DebugCaseButton } from "@/workspace/debug/DebugPanel";

export type DebugCase = {
  onDebug: (input: CustomInput, label: string) => void;
  /** The same trace, opened on its drawings in Code and picture. */
  onSee: (input: CustomInput, label: string) => void;
  /** Why debugging is unavailable (another language, a judge run going on), or null. */
  disabledReason: string | null;
  /** This language and kind of problem has a debugger at all. */
  available: boolean;
};

export const DebugCaseContext = createContext<DebugCase | null>(null);

/** "See what your code did" for a failed test. A language without a debugger (PHP, Rust) has
 * no button; the reason stands there instead. */
export function SeeWhatItDid({ input, label }: { input: CustomInput; label: string }) {
  const { t } = useTranslation();
  const ctx = useContext(DebugCaseContext);
  if (!ctx) return null;
  if (!ctx.available) return <p className="text-[13px] text-muted-foreground" data-testid="no-debugger">{ctx.disabledReason}</p>;
  return (
    <Button onClick={() => ctx.onSee(input, label)} disabled={ctx.disabledReason !== null} title={ctx.disabledReason ?? undefined} data-testid="see-what">
      {t("results.see")}
    </Button>
  );
}

/** The "Debug this case" button for one test, or nothing outside a workspace. */
export function DebugThisCase({ input, label, className, onlyIfAny = false }: { input: CustomInput | null; label: string; className?: string; /** Nothing where the language has no debugger (the reason stands elsewhere). */ onlyIfAny?: boolean }) {
  const ctx = useContext(DebugCaseContext);
  if (!ctx || input === null || (onlyIfAny && !ctx.available)) return null;
  return <DebugCaseButton onDebug={() => ctx.onDebug(input, label)} disabledReason={ctx.disabledReason} className={className} />;
}
