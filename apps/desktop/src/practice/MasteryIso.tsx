// The mastery map in Iso (F5): one block per Learn subject on a floor, a tower of cubes as tall
// as the topics you watched to the end, on a footprint for all its topics; the subject's short
// name on a post. Static (no motion), drawn by the stage.
import { useCallback } from "react";
import { Stage, type SceneFn } from "@katabox/stage/react";
import { SHAPES, Scene, layersOf } from "@katabox/stage";
import { useStageThemeId } from "@/learn/iso/IsoView";

export type MasteryBlock = { id: string; name: string; total: number; done: number };

const CUBE = SHAPES.cube(0.8);
const PAD = SHAPES.slab(1.5, 1.5, 0.2);
const COLS = 4;
const STEP = 3.6;

export default function MasteryIso({ blocks, label }: { blocks: MasteryBlock[]; label: string }) {
  const theme = useStageThemeId();
  const scene = useCallback<SceneFn>(
    ({ theme: th }) => {
      const sc = new Scene(th);
      const rows = Math.ceil(blocks.length / COLS);
      sc.floor({ x0: -1.4, x1: (COLS - 1) * STEP + 1.4, y0: -1.4, y1: (rows - 1) * STEP + 1.4 });
      blocks.forEach((b, i) => {
        const x = (i % COLS) * STEP;
        const y = Math.floor(i / COLS) * STEP;
        // The footprint: every topic of the subject; the tower: the watched ones.
        sc.prism({ x, y, h: 0.08 + Math.min(b.total, 20) * 0.01, ring: PAD, fam: "sand", thin: true, noShadow: true, id: `pad-${b.id}` });
        const cubes = Math.min(b.done, 12);
        for (let k = 0; k < cubes; k++) {
          sc.prism({ x, y, z: 0.1 + k * 0.42, h: 0.38, ring: CUBE, fam: "green", noShadow: k > 0, id: `m-${b.id}-${k}` });
        }
        sc.prism({ x: x + 0.01, y: y + 0.01, z: 0.1 + cubes * 0.42, h: 0.01, ring: SHAPES.cube(0.1), fam: "sand", thin: true, noShadow: true, tag: `${b.name.split(" ")[0]} ${b.done}/${b.total}`, id: `tag-${b.id}` });
      });
      return { layers: layersOf(sc.build()), alt: label };
    },
    [blocks, label],
  );
  return (
    <div data-testid="mastery-iso">
      <Stage scene={scene} theme={theme} view="iso" reducedMotion className="block h-[320px] w-full" pad={18} />
    </div>
  );
}
