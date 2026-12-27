// What a study plan still holds, for the cards on Home and Practice.
import type { PlanView } from "@/bindings";

const DAY_MS = 86_400_000;

/** Today's items, plus earlier ones still pending. */
export const dueItems = (plan: PlanView, today: string) => plan.items.filter((i) => i.day === today || (i.day < today && i.status === "pending"));

export function planLeft(plan: PlanView, today: string) {
  const left = plan.items.filter((i) => i.status === "pending");
  return {
    /** Days until the plan ends. */
    days: Math.max(0, Math.round((Date.parse(plan.end_day) - Date.parse(today)) / DAY_MS)),
    /** To do today, what earlier days left included. */
    now: dueItems(plan, today).filter((i) => i.status === "pending").length,
    left: left.length,
    topics: left.filter((i) => i.kind === "topic").length,
    problems: left.filter((i) => i.kind === "problem").length,
  };
}
