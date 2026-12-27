import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { InstallPanel } from "@/languages/InstallPanel";

/** Shown while no language is installed: choose, see sizes, install, then go Home. */
export function FirstRun({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-[1000px] space-y-6 p-8" data-testid="first-run">
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <Logo className="size-9" />
          <h1 className="text-[30px] leading-tight font-[750] tracking-[-0.02em]">{t("install.firstRunTitle")}</h1>
        </div>
        <p className="text-base text-muted-foreground">{t("install.firstRunIntro")}</p>
      </div>
      <InstallPanel
        onDone={onDone}
        extraActions={
          <Button variant="ghost" onClick={onSkip}>
            {t("install.notNow")}
          </Button>
        }
      />
    </div>
  );
}
