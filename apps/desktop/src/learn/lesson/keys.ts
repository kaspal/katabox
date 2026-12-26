// A lesson's own keys, beside the player's (engine/keys.ts): Enter goes on, 1 to 3 pick an
// answer. Keys a focused control handles are left alone.
import { ACTIVATES, OWNS_KEYS } from "../engine/keys";

export type LessonKey = { kind: "next" } | { kind: "pick"; option: number };

export function lessonKey(
  e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "repeat" | "defaultPrevented" | "target">,
): LessonKey | null {
  if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return null;
  const target = e.target instanceof Element ? e.target : null;
  if (e.key === "Enter") return target?.closest(`${OWNS_KEYS}, ${ACTIVATES}`) ? null : { kind: "next" };
  // A focused tab takes the arrows and Enter, never a digit.
  if (/^[1-3]$/.test(e.key) && !target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]'))
    return { kind: "pick", option: Number(e.key) - 1 };
  return null;
}
