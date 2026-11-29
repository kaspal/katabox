// The Iso view of a step (ADR 0042, K3): the stage's <Stage view="iso"> with the snapshot
// adapter in isoScene.ts. Colours are the stage's own theme for the app theme (equal to the
// family tokens: the bridge test). Each step change is one display-list write, so Iso shows
// still frames (nothing to reduce for reduced motion); the stage fits it once visible.
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Stage, type SceneFn } from "@katabox/stage/react";
import type { ThemeId } from "@katabox/stage";
import { useSyncExternalStore } from "react";
import type { Step, TracerDef } from "../engine/types";
import { SceneFallback, sceneSummary } from "../scenes/common";
import { useReducedMotion } from "../engine/media";
import { isoScene } from "./isoScene";

/** The app theme as a stage theme id (high contrast keeps its base theme). */
export function useStageThemeId(): ThemeId {
  return useSyncExternalStore(
    (cb) => {
      if (typeof MutationObserver === "undefined") return () => {};
      const mo = new MutationObserver(cb);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
      return () => mo.disconnect();
    },
    () => {
      const id = document.documentElement.dataset.theme;
      return id === "ink" || id === "blueprint" ? id : "paper";
    },
  );
}

export function IsoView({ step, def, maxValue }: { step: Step; def: TracerDef; maxValue: number }) {
  const { t } = useTranslation();
  const theme = useStageThemeId();
  const reduce = useReducedMotion();
  const alt = sceneSummary(t, step);
  const scene = useCallback<SceneFn>(
    ({ theme: th }) =>
      isoScene({
        step,
        scene: def.scene,
        maxValue,
        theme: th,
        alt,
        // "@key" notes are translated, as in the 2D scenes.
        noteText: (n) => (n.startsWith("@") ? t(`learn.stage.notes.${n.slice(1)}` as "learn.title") : n),
      }),
    [step, def.scene, maxValue, alt, t],
  );
  return (
    <div className="relative w-full" data-testid="iso-scene">
      <Stage scene={scene} theme={theme} view="iso" reducedMotion={reduce} className="block h-[300px] w-full" pad={18} />
      <SceneFallback t={t} step={step} def={def} />
    </div>
  );
}
