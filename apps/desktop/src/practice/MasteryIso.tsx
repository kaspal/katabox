// The mastery map in Iso: one plate per Learn subject, with a tower of cubes as tall as the
// topics you watched to the end, and its short name and count in front. Nothing moves.
import { useMemo, useRef } from "react";
import type { Box, Piece, Stage, Tag } from "@katabox/stage/canvas";
import { CanvasScene } from "@/learn/canvas/CanvasScene";
import { useCanvasTheme } from "@/learn/canvas/useCanvasTheme";
import type { Scene } from "@/learn/poses/common";

export type MasteryBlock = { id: string; name: string; total: number; done: number };

const COLS = 5, X = 2.5, Y = 2.5, CUBE = 0.3, MOST = 12;
export const MASTERY_PAD: [number, number, number, number] = [12, 12, 12, 12];

export function masteryScene(blocks: readonly MasteryBlock[]): Scene {
  const pieces: Record<string, Piece> = {}, tags: Tag[] = [];
  let top = 0.4;
  blocks.forEach((b, k) => {
    const x = (k % COLS) * X, y = Math.floor(k / COLS) * Y, cubes = Math.min(b.done, MOST);
    // The plate stands for all topics of the subject, the tower for those watched.
    const plate = 0.1 + Math.min(b.total, 20) * 0.01;
    pieces[`pad-${b.id}`] = { x, y, z: 0, w: 1.5, d: 1.5, h: plate, r: 0.2, f: "sand" };
    for (let q = 0; q < cubes; q++) pieces[`m-${b.id}-${q}`] = { x, y, z: plate + q * CUBE, w: 0.8, d: 0.8, h: CUBE, r: 0.12, f: "green", ...(q ? { ns: true } : {}) };
    top = Math.max(top, plate + cubes * CUBE);
    tags.push({ id: b.id, x: x + 0.75, y: y + 0.75, z: 0, t: `${b.name.split(" ")[0]}\n${b.done}/${b.total}`, side: "below", gap: 4, size: 12, tone: "ink", bold: true });
  });
  const rows = Math.max(1, Math.ceil(blocks.length / COLS)), cols = Math.max(1, Math.min(COLS, blocks.length));
  const box: Box = [-0.75, (cols - 1) * X + 0.75, -0.75, (rows - 1) * Y + 0.75, 0, top];
  return { shot: { box, flat: "top", yaw: 45, room: [0, 30, 34, 30], text: null, kmax: 56 }, pose: () => ({ pieces, tags }) };
}

const NOTHING: never[] = [];

export default function MasteryIso({ blocks, label }: { blocks: MasteryBlock[]; label: string }) {
  const theme = useCanvasTheme(), stage = useRef<Stage | null>(null);
  const key = JSON.stringify(blocks);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const scene = useMemo(() => masteryScene(blocks), [key]);
  return (
    <div data-testid="mastery-iso" className="relative h-[420px] w-full overflow-hidden rounded-xl border-[1.5px] border-border">
      <CanvasScene stage={stage} scene={scene} index={0} theme={theme} view="iso" still label={label} pad={MASTERY_PAD} keepOut={NOTHING} />
    </div>
  );
}
