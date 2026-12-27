// The presets and the fields of "Your input", with the message for one that does not fit.
import { useId, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { LearnInput } from "@/bindings";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { fieldsOf, presetIds, valueLimits, type PresetId } from "../engine/inputs";
import type { TracerDef } from "../engine/types";
import type { TraceError } from "../engine/useTrace";

function errorText(t: TFunction, e: TraceError): string {
  switch (e.code) {
    case "count":
      return t("learn.input.errors.count", { min: e.min, max: e.max });
    case "nan":
      return t("learn.input.errors.nan", { token: e.token });
    case "range":
      return t("learn.input.errors.range", { value: e.value, min: e.min, max: e.max });
    case "steps":
      return t("learn.input.errors.steps", { max: e.max });
    case "unsorted":
      return t("learn.input.errors.unsorted");
    case "target":
      return t("learn.input.errors.target", { min: e.min, max: e.max });
    case "custom": {
      // A `field` parameter is a field key: show its label.
      const params = { ...e.params };
      if (typeof params.field === "string") params.field = t(`learn.input.field.${params.field}` as "learn.title");
      return t(`learn.input.errors.custom.${e.key}` as "learn.title", params);
    }
  }
}

export type InputRowProps = {
  def: TracerDef;
  input: LearnInput;
  presets: string[];
  values: number[];
  error: TraceError | null;
  onPreset: (id: PresetId) => boolean;
  onCustom: (texts: readonly string[]) => boolean;
  onClearError: () => void;
};

/** Presets and "your own" input: one field per part of the input (values, a target, n,
 * or a structured topic's fields such as operations or text). */
export function InputRow({ def, input, presets, values, error, onPreset, onCustom, onClearError }: InputRowProps) {
  const { t } = useTranslation();
  const fields = fieldsOf(def, values);
  const [texts, setTexts] = useState<string[]>(() => fields.map((f) => f.text));
  const errorId = useId();
  const vl = valueLimits(def);
  const offered = presetIds(def).filter((p) => presets.includes(p));
  const label = (key: string) => t(`learn.input.field.${key}` as "learn.title");
  return (
    <div className={"flex flex-wrap items-start gap-2 text-sm"}>
      <span className={"w-full text-muted-foreground"}>{t("learn.input.label")}</span>
      {offered.map((p) => (
        <Button
          key={p}
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          onClick={() => {
            onPreset(p);
            setTexts(fields.map(() => ""));
          }}
          data-preset={p}
        >
          {t(`learn.input.presets.${p}` as "learn.title")}
        </Button>
      ))}
      <form
        className={"flex w-full flex-col gap-1 pt-1"}
        onSubmit={(e) => {
          e.preventDefault();
          onCustom(texts);
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {fields.map((f, k) => {
            // Lists and text get a wide box; single numbers (n, a target, a capacity) a short one.
            const short = !["values", "ops", "text", "words", "pattern", "edges", "grid", "map", "word", "segments", "distances", "first", "second", "parents", "pairs", "points", "intervals", "items"].includes(f.key);
            return (
              <div key={f.key} className="flex items-center gap-1.5">
                <label htmlFor={`${errorId}-${f.key}`} className="text-muted-foreground">
                  {label(f.key)}
                </label>
                <input
                  id={`${errorId}-${f.key}`}
                  value={texts[k] ?? ""}
                  onChange={(e) => {
                    const next = [...texts];
                    next[k] = e.target.value;
                    setTexts(next);
                    if (error) onClearError();
                  }}
                  aria-label={
                    f.key === "values"
                      ? t("learn.input.custom_label", { min: vl.min_len, max: vl.max_len, lo: input.min, hi: input.max })
                      : f.key === "count"
                        ? t("learn.input.count_label", { lo: input.min, hi: input.max })
                        : undefined
                  }
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? errorId : undefined}
                  placeholder={f.text}
                  className={cn(
                    "h-9 rounded-md border bg-card px-2.5 font-mono text-[13px] aria-invalid:border-destructive",
                    short ? "w-16" : "w-56",
                  )}
                  data-field={f.key}
                />
              </div>
            );
          })}
          <Button type="submit" size="sm" variant="secondary">
            {t("learn.input.apply")}
          </Button>
        </div>
        {error && (
          <p id={errorId} role="alert" className="text-xs text-destructive">
            {errorText(t, error)}
          </p>
        )}
      </form>
    </div>
  );
}
