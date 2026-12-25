// Towers of Hanoi: three pegs, discs that only move from the top, and the open calls as a
// pile of plates beside them.
import type { Box, Piece, Pose, Tag } from "@katabox/stage/canvas";
import { fitText, len, maxOf, tray, type SceneBuilder } from "./common";

export const hanoi: SceneBuilder = (ctx) => {
  const { steps, words } = ctx;
  const n = maxOf(steps.map((s) => maxOf((s.pegs ?? []).flat())), 1), H = 0.42;
  const wide = 1.15 + (n - 1) * 0.32, gap = wide + 0.35, deep = maxOf(steps.map((s) => s.stack?.length ?? 0));
  const chars = maxOf(steps.map((s) => maxOf((s.stack ?? []).map((e) => len(e.text)))), 1), pw = chars * 0.6 * 0.38 + 0.4;
  const top = n * H + 0.55, cx = gap * 2 + wide / 2 + 0.7 + pw / 2;
  const box: Box = [-wide / 2 - 0.15, deep ? cx + pw / 2 : gap * 2 + wide / 2 + 0.15, -wide / 2, wide / 2, -0.24, Math.max(top, deep * 0.62)];
  const pose = (index: number): Pose => {
    const step = steps[index]!, pieces: Record<string, Piece> = {}, tags: Tag[] = [];
    pieces["tray"] = tray(-wide / 2 - 0.15, gap * 2 + wide / 2 + 0.15, 0, { d: wide + 0.2, h: 0.24, z: -0.24, fl: -0.24 });
    let call: Pose["call"] = null;
    for (let k = 0; k < 3; k++) {
      pieces[`peg${k}`] = { x: k * gap, y: 0, w: 0.2, d: 0.2, r: 0.1, h: top, f: "slate", ns: true, in: 0 };
      tags.push({ id: `peg${k}`, x: k * gap, y: wide / 2, z: -0.12, t: words.stage("peg", { peg: k + 1 }), side: "below", gap: 7, bold: true });
    }
    step.pegs?.forEach((discs, p) => discs.forEach((size, level) => {
      const on = step.active === size, w = 1.15 + (size - 1) * 0.32;
      pieces[`d${size}`] = { x: p * gap, y: 0, z: level * H, fl: level * H, w, d: w, r: w / 2, h: H - 0.04, t: String(size), fs: 0.32, f: on ? "orange" : "violet", in: 1.4 };
      if (on) call = { at: `d${size}`, t: `${size} \u2192 ${words.stage("peg", { peg: p + 1 }).toLowerCase()}` };
    }));
    if (deep) {
      step.stack?.forEach((e, k) => {
        pieces[`s${e.id}`] = { x: cx, y: 0, z: k * 0.62, fl: k * 0.62, w: pw, d: 1, h: 0.56, r: 0.14, t: e.text, fs: fitText(chars, pw, 0.38), f: k === step.stack!.length - 1 ? "yellow" : "sand", ns: k > 0, in: 0.8 };
      });
      pieces["calls"] = tray(cx - pw / 2 - 0.15, cx + pw / 2 + 0.15, 0, { d: 1.3, h: 0.24, z: -0.24, fl: -0.24, r: 0.2 });
      tags.push({ id: "calls", x: cx, y: 0.65, z: -0.12, t: words.stage("call_stack"), side: "below", gap: 7, bold: true, loose: true });
    }
    return { pieces, tags, call, mv: 620 };
  };
  return { pose, shot: { box, flat: "front", yaw: 45, room: [34, 0, 26, 0], text: { fs: 0.32, at: "front" }, floor: -0.24 } };
};
