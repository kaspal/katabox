// The soft look of the controls on and under a scene.
import { cn } from "@/lib/utils";

export const SOFT = "shadow-[0_1px_2px_rgb(84_60_24/0.14),0_4px_12px_rgb(84_60_24/0.08)] hc:shadow-[inset_0_0_0_1px_var(--ol)] dark:shadow-[0_1px_2px_rgb(0_0_0/0.5),0_4px_12px_rgb(0_0_0/0.35)]";
export const CONTROL = cn("flex h-11 flex-none items-center justify-center rounded-[14px] bg-chip font-semibold text-foreground hover:bg-accent", SOFT);
