// Bubble, selection and quick sort. Quick Sort is the approved lesson: low blocks, the
// part smaller than the pivot in blue, the pivot in violet.
import type { SceneBuilder } from "./common";
import { rowScene } from "./row";

export const bars: SceneBuilder = (ctx) => {
  const quick = ctx.def.id === "quick-sort";
  const scene = rowScene(ctx, { bars: !!ctx.compare || !quick });
  if (!quick) return scene;
  return {
    ...scene,
    pose: (index) => {
      const pose = scene.pose(index), step = ctx.steps[index]!, { lo, i } = step.vars;
      const placed = step.narration.key.endsWith(".place");
      // Everything from lo up to i is smaller than the pivot.
      if (typeof lo === "number" && typeof i === "number")
        for (let p = lo; p < i; p++) {
          const c = pose.pieces[`c${step.items[p]!.id}`]!;
          if ((step.roles[p] ?? "idle") === "idle") c.f = "blue";
        }
      step.items.forEach((it, p) => {
        const c = pose.pieces[`c${it.id}`]!;
        if (placed && p === i) Object.assign(c, { f: "green", glow: 1, dim: 0 });
        else if (step.roles[p] === "swap") c.f = placed ? "sand" : p === i ? "blue" : "orange";
        else if (step.roles[p] === "pivot" && step.narration.key.endsWith(".pivot")) c.glow = 1;
      });
      if (ctx.compare) return pose;
      // The violet block and its callout already say "pivot"; the pins are i and j.
      pose.pins = pose.pins!.filter((p) => p.id !== "pivot" && !(step.narration.key.endsWith(".pivot") && p.id === "i"));
      const pv = step.items.findIndex((_, p) => step.roles[p] === "pivot");
      if (step.narration.key.endsWith(".pivot") && pv >= 0) pose.call = { at: `c${step.items[pv]!.id}`, t: ctx.words.role("pivot").toLowerCase(), c: "p" };
      return pose;
    },
  };
};
