// Hash tables: chaining as lanes of keys, open addressing as one row of slots; and the bits
// of a Bloom filter. The slots visited for a key are numbered in order.
import type { Box, Callout, Piece, Pin, Pose, Tag } from "@katabox/stage/canvas";
import type { Item, Step } from "../engine/types";
import { around, fitText, len, maxOf, S, tray, type SceneBuilder } from "./common";
import { textOf } from "./row";
import { drawStrip, nameInFront, planStrip, stripAt } from "./strip";

const TOMB = -2;

export const hash: SceneBuilder = (ctx) => {
  const { steps, words } = ctx;
  const of = (s: Step) => s.hash!;
  const chain = of(steps[0]!).mode === "chain";
  const m = maxOf(steps.map((s) => of(s).buckets.length), 1);
  const depth = chain ? Math.max(2, maxOf(steps.map((s) => maxOf(of(s).buckets.map((b) => b.length))))) : 1;
  const chars = maxOf(steps.map((s) => maxOf(of(s).buckets.map((b) => maxOf(b.map((it) => len(String(it.value))))))), 1);
  const fs = fitText(chars, 0.86, 0.5), pitch = chain ? 1.24 : S;
  const end = (depth - 1) * 1.04 + 0.75;
  const strip = planStrip(steps.map((s) => s.aux), Math.max(6, m * pitch));
  // The numbers of the slots end where the strip begins, so its name goes in front of it.
  const low = end + (chain ? 0.6 : 0.1), front = end + 0.35, right = (m - 1) * pitch + 0.75, lie = stripAt(strip, -0.6, right, front);
  const box: Box = [-0.75, right, -0.75, strip ? front + strip.height : low, -0.3, 1.2];
  const parts: Box[] = [[-0.75, right, -0.75, low, -0.3, 1.2], ...lie.box];
  const pose = (index: number): Pose => {
    const step = steps[index]!, h = of(step), pieces: Record<string, Piece> = {}, tags: Tag[] = [], pins: Pin[] = [], active: [number, number][] = [];
    const last = h.probe.at(-1);
    let call: Callout | null = null;
    if (!chain) pieces["tray"] = tray(-0.71, (m - 1) * pitch + 0.71, 0);
    h.buckets.forEach((bucket, b) => {
      const x = b * pitch, visit = h.probe.indexOf(b), on = last === b;
      if (chain) pieces[`lane${b}`] = { ...tray(x - 0.56, x + 0.56, end / 2 - 0.32, { d: end + 0.44, h: 0.22, z: -0.22, r: 0.24, fl: -0.22 }), ...(on ? { f: "orange" as const } : visit >= 0 ? { f: "yellow" as const } : {}) };
      else if (visit >= 0) pieces[`lane${b}`] = { x, y: 0, z: 0, w: 1.06, d: 1.14, h: 0.07, r: 0.24, f: on ? "orange" : "yellow", flat: true, fl: 0, ns: true, in: 0 };
      tags.push({ id: `b${b}`, x, y: chain ? end + 0.12 : 0.68, z: -0.17, t: String(b), side: chain ? "below" : "edge", weak: visit < 0, size: 11.5, ...(visit >= 0 ? { tone: "ink" as const, bold: true } : {}) });
      if (h.probe.length > 1 && visit >= 0) tags.push({ id: `v${b}`, x, y: -0.6, z: 0.5, t: `#${visit + 1}`, side: "above", gap: 6, bold: true, tone: "j", size: 12, loose: true });
      if (on) active.push([x, 0]);
      const up = visit >= 0 && !chain ? 0.07 : 0;
      if (bucket.length === 0) pieces[`gap${b}`] = { x, y: 0, z: up, h: 0.01, ghost: true, in: 0 };
      bucket.forEach((it: Item, k) => {
        if (it.value === TOMB) {
          pieces[`c${it.id}`] = { x, y: k * 1.04, z: up, fl: 0, h: 0.16, t: "\u2715", fs: 0.5, lt: "top", f: "slate", quiet: true, in: 0.4 };
          return;
        }
        const mine = on && it.value === h.key;
        pieces[`c${it.id}`] = { x, y: k * 1.04, z: mine ? up + 0.3 : up, fl: up, h: 0.66, t: textOf(it), fs, ...(chain ? { lt: "top" as const, h: 0.5 } : {}), f: mine ? "green" : on ? "orange" : "sand" };
        if (mine) call = null;
      });
      if (on && h.key !== null) {
        const top = bucket.find((it) => it.value === h.key) ?? bucket.at(-1);
        const at = top ? `c${top.id}` : `gap${b}`;
        const t = visit === 0 && h.home === b ? `${h.key} mod ${m} = ${b}` : top && top.value !== TOMB && top.value !== h.key ? `${top.value} \u2260 ${h.key}` : String(h.key);
        call = { at, t, c: top?.value === h.key ? "i" : "j" };
      }
    });
    const s = drawStrip(ctx, step.aux, strip, "x", lie.x, front, step.aux ? words.row(step.aux.label) : undefined);
    return { pieces: { ...pieces, ...s.pieces }, tags: [...tags, ...nameInFront(s.tags, strip, front)], pins: [...pins, ...s.pins], call, focus: around(active, 1.6) };
  };
  return { pose, shot: { box, parts, flat: "top", yaw: 45, room: [36, 0, chain ? 4 : 14, strip ? 34 : 0], text: { fs: Math.min(fs, strip?.fs ?? 1), at: chain ? "top" : "front" }, floor: -0.3 } };
};

export const bitsArray: SceneBuilder = (ctx) => {
  const { steps } = ctx;
  const m = maxOf(steps.map((s) => s.bitArray?.bits.length ?? 0), 1), per = m > 12 ? Math.ceil(m / 2) : m;
  const line = 3.1, lines = Math.ceil(m / per), end = (lines - 1) * line + 0.75;
  const strip = planStrip(steps.map((s) => s.aux), per * S);
  const front = end + 0.3, right = (per - 1) * S + 0.75, lie = stripAt(strip, -0.6, right, front);
  const box: Box = [-0.75, right, -0.75, strip ? front + strip.height : end, -0.34, 1];
  const parts: Box[] = [[-0.75, right, -0.75, end, -0.34, 1], ...lie.box];
  const pose = (index: number): Pose => {
    const step = steps[index]!, a = step.bitArray!, pieces: Record<string, Piece> = {}, tags: Tag[] = [], active: [number, number][] = [];
    const hit = new Set(a.hits);
    let call: Callout | null = null;
    for (let l = 0; l < lines; l++) pieces[`tray${l}`] = tray(-0.71, (Math.min(per, m - l * per) - 1) * S + 0.71, l * line);
    a.bits.forEach((bit, k) => {
      const x = (k % per) * S, y = Math.floor(k / per) * line, on = hit.has(k), miss = a.miss === k;
      pieces[`b${k}`] = { x, y, z: on || miss ? 0.26 : 0, fl: 0, h: bit ? 0.6 : 0.12, t: String(bit), fs: 0.46, lt: "top", quiet: !bit, f: miss ? "red" : on ? "orange" : bit ? "blue" : "sand", in: 0.7 };
      tags.push({ id: `i${k}`, x, y: y + 0.68, z: -0.17, t: String(k), side: "edge", weak: !on && !miss, size: 11, ...(on || miss ? { tone: "ink" as const, bold: true } : {}) });
      if (on || miss) active.push([x, y]);
    });
    if (a.key !== null && a.key !== undefined) {
      const at = a.miss ?? a.hits.at(-1);
      if (at !== undefined) call = { at: `b${at}`, t: `${a.key} \u2192 ${a.hits.join(", ")}`, c: a.miss === at ? "j" : "n" };
    }
    const s = drawStrip(ctx, step.aux, strip, "x", lie.x, front);
    return { pieces: { ...pieces, ...s.pieces }, tags: [...tags, ...nameInFront(s.tags, strip, front)], pins: s.pins, call, focus: around(active, 1.2) };
  };
  return { pose, shot: { box, parts, flat: "top", yaw: 45, room: [48, 0, 10, strip ? 34 : 0], text: { fs: Math.min(0.46, strip?.fs ?? 1), at: "top" }, floor: -0.34 } };
};
