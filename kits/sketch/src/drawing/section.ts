import type { z } from "zod";
import type { ChildShape, group, SectionShape } from "./kinds.ts";

/**
 * A side-on cut through ground and water, drawn from a few numbers: reaches of water side
 * by side, each on its own floor at its own level, with a gate between each pair. The kit
 * works out every join, so an AI never hand-places one:
 * - a gate stands wholly on the higher of its two floors (the sill), its face flush with the step;
 * - each reach's water runs exactly from gate face to gate face, from its floor to its level,
 *   and never above its banks;
 * - an open gate fades to a dashed outline and the water runs through its slot, so it can't
 *   read as a wall; a shut one is solid from the sill to above the banks;
 * - a gate's paddle is a slot at its foot, and water visibly runs through it, high side to low;
 * - `head` marks the level difference across a gate, and the push of the deeper side.
 * Pure: it turns resolved numbers into ordinary sketch shapes, every frame. A section of the same
 * reaches and gates always makes the same parts in the same order (hidden ones at opacity 0), so a
 * value moving or a step changing never makes a part draw in again.
 */

type Group = z.output<typeof group>;
type Out = Exclude<ChildShape, { kind: "group" }>;

/** Water within this of another level counts as level with it (no flow, no push). */
export const SAME_LEVEL = 0.05;

export interface Slot {
  /** Left and right faces of the gate, in drawing units. */
  l: number;
  r: number;
  /** Height the gate stands on: the higher of its two floors. */
  sill: number;
  /** Height of its top: above both banks. */
  top: number;
}

export interface SectionLayout {
  /** Each reach's water: left and right edge, floor, and the level drawn (never above its banks). */
  waters: { l: number; r: number; floor: number; level: number; bank: number }[];
  slots: Slot[];
  /** The bed line: floors and sills, left to right, as [x, height]. */
  bed: [number, number][];
  /** Ends of the section, and the thickness of a gate. */
  x0: number;
  x1: number;
  thick: number;
}

const finite = (n: number, or = 0) => (Number.isFinite(n) ? n : or);

/** Where everything goes, in drawing units, heights measured up from the section's base. */
export function layoutSection(s: SectionShape): SectionLayout {
  const reaches = s.reaches.map((r) => {
    const floor = finite(r.floor);
    const bank = finite(r.bank ?? NaN, Math.max(...s.reaches.map((q) => finite(q.level))) + 4);
    return { w: Math.max(0, finite(r.w)), floor, bank: Math.max(bank, floor), level: finite(r.level, floor) };
  });
  const total = reaches.reduce((a, r) => a + r.w, 0);
  const thick = finite(s.thick ?? NaN, Math.max(1, total * 0.022));
  const x0 = finite(s.x);
  const edges: number[] = [x0];
  for (const r of reaches) edges.push(edges.at(-1)! + r.w);

  const slots: Slot[] = [];
  for (let i = 0; i + 1 < reaches.length; i++) {
    const [a, b] = [reaches[i]!, reaches[i + 1]!];
    const at = edges[i + 1]!;
    // The gate stands on the higher floor, its face flush with the step down to the lower one.
    const [l, r] = b.floor > a.floor ? [at, at + thick] : a.floor > b.floor ? [at - thick, at] : [at - thick / 2, at + thick / 2];
    const sill = Math.max(a.floor, b.floor);
    slots.push({ l, r, sill, top: Math.max(a.bank, b.bank) + thick });
  }
  const waters = reaches.map((r, i) => {
    const l = i === 0 ? edges[0]! : slots[i - 1]!.r;
    const rr = i === reaches.length - 1 ? edges.at(-1)! : slots[i]!.l;
    return { l, r: Math.max(l, rr), floor: r.floor, bank: r.bank, level: Math.min(Math.max(r.level, r.floor), r.bank) };
  });
  const bed: [number, number][] = [];
  const push = (x: number, h: number) => {
    const last = bed.at(-1);
    if (last && Math.abs(last[0] - x) < 1e-9 && Math.abs(last[1] - h) < 1e-9) return;
    bed.push([x, h]);
  };
  waters.forEach((w, i) => {
    push(w.l, w.floor);
    push(w.r, w.floor);
    const slot = slots[i];
    if (slot) {
      push(slot.l, slot.sill);
      push(slot.r, slot.sill);
    }
  });
  return { waters, slots, bed, x0, x1: edges.at(-1)!, thick };
}

/** The section as an ordinary group of sketch shapes, in the drawing's units. `up` is the frame's yUp. */
export interface SectionFit {
  /** Screen px per drawing unit, and how wide words are in px: names only go where they fit. */
  scale: number;
  measure: (text: string, size: number, bold: boolean) => number;
}

export function expandSection(s: SectionShape, up: boolean, fit: SectionFit = { scale: 5, measure: (t) => t.length * 6.5 }): Group {
  const L = layoutSection(s);
  const base = finite(s.y);
  const Y = (h: number) => (up ? base + h : base - h);
  const H = (h: number) => (up ? h : -h);
  const id = s.id ?? "section";
  const out: ChildShape[] = [];
  const add = (x: Out) => out.push(x);
  const rect = (x: number, w: number, h0: number, h1: number, extra: Partial<Extract<Out, { kind: "rect" }>>) =>
    ({ kind: "rect", x, y: Y(h0), w, h: H(h1 - h0), corners: "square", ...extra }) as Extract<Out, { kind: "rect" }>;

  // 1. The banks behind the water: a wall up to each reach's bank. Behind a gate the taller wall runs on,
  //    so the step between banks sits at a gate face and never shows through an open gate.
  const bankTop: [number, number][] = [];
  L.waters.forEach((w, i) => {
    bankTop.push([w.l, Y(w.bank)], [w.r, Y(w.bank)]);
    const slot = L.slots[i];
    if (slot) {
      const tall = Math.max(w.bank, L.waters[i + 1]!.bank);
      bankTop.push([slot.l, Y(tall)], [slot.r, Y(tall)]);
    }
  });
  const coping = bankTop.filter((p, i) => i === 0 || p[0] !== bankTop[i - 1]![0] || p[1] !== bankTop[i - 1]![1]);
  add({ kind: "path", points: [[L.x0, Y(0)], ...coping, [L.x1, Y(0)]], closed: true, tone: "muted", fill: "soft", line: "none" });
  add({ kind: "path", points: coping, tone: "muted", weight: "fine" });

  // 2. Water: each reach from its floor to its level, gate face to gate face; through a gate's slot as it opens.
  s.reaches.forEach((r, i) => {
    const w = L.waters[i]!;
    add(rect(w.l, w.r - w.l, w.floor, w.level, { ...(r.id ? { id: r.id } : {}), hue: "blue", fill: "soft", line: "none", ...(w.level - w.floor < 1e-6 ? { opacity: 0 } : {}) }));
  });
  const names: Out[] = [];
  // A reach's name sits in its water, low and centred, clear of the surface and the gates; if the water
  // is too small for it at this size, on the bank wall above the water; if neither fits, it waits.
  const pad = 4 / fit.scale;
  const tall = 15 / fit.scale;
  s.reaches.forEach((r, i) => {
    const w = L.waters[i]!;
    if (!r.label) return;
    const wide = fit.measure(r.label, 12, false) / fit.scale;
    const across = w.r - w.l >= wide + 2 * pad;
    const deep = w.level - w.floor;
    const wall = w.bank - w.level;
    const at = across && deep >= tall + 2 * pad ? w.floor + Math.max(pad + tall / 2, deep * 0.3) : across && wall >= tall + pad ? w.level + wall / 2 : undefined;
    names.push({ kind: "text", x: (w.l + w.r) / 2, y: Y(at ?? w.floor), text: r.label, size: "small", opacity: at === undefined ? 0 : 1 });
  });
  L.slots.forEach((slot, i) => {
    const open = clamp01(s.gates[i]?.open ?? 0);
    const level = Math.min(L.waters[i]!.level, L.waters[i + 1]!.level);
    add(rect(slot.l, slot.r - slot.l, slot.sill, Math.max(level, slot.sill), { hue: "blue", fill: "soft", line: "none", opacity: level > slot.sill ? open : 0 }));
  });
  // Surfaces: one line per reach, joined across an open gate.
  L.waters.forEach((w) => {
    add({ kind: "line", from: [w.l, Y(w.level)], to: [w.r, Y(w.level)], hue: "blue", opacity: w.level - w.floor > 1e-6 ? 1 : 0 });
  });
  L.slots.forEach((slot, i) => {
    const open = clamp01(s.gates[i]?.open ?? 0);
    const [a, b] = [L.waters[i]!, L.waters[i + 1]!];
    add({ kind: "line", from: [slot.l, Y(a.level)], to: [slot.r, Y(a.level)], hue: "blue", opacity: Math.abs(a.level - b.level) < SAME_LEVEL && a.level > slot.sill ? open : 0 });
  });

  // 3. Ground: one body under every floor and sill, its top edge drawn as the bed.
  const bed = L.bed.map(([x, h]) => [x, Y(h)] as [number, number]);
  add({ kind: "path", points: [[L.x0, Y(0)], ...bed, [L.x1, Y(0)]], closed: true, hue: "brown", fill: "soft", line: "none" });
  add({ kind: "path", points: bed });

  let lastName: { r: number; lifted: boolean } | undefined;
  // 4. Gates, standing on their sills, with their paddles, flow and head marks.
  L.slots.forEach((slot, i) => {
    const g = s.gates[i] ?? {};
    const open = clamp01(g.open ?? 0);
    const paddle = clamp01(g.paddle ?? 0);
    const [a, b] = [L.waters[i]!, L.waters[i + 1]!];
    const parts: Out[] = [];
    const wSlot = slot.r - slot.l;
    parts.push(rect(slot.l, wSlot, slot.sill, slot.top, { tone: "ink", fill: "soft", opacity: 1 - open }));
    parts.push(rect(slot.l, wSlot, slot.sill, slot.top, { tone: "muted", fill: "none", line: "dashed", weight: "fine", opacity: open }));
    // The paddle: a slot at the gate's foot that opens upward, full of water.
    const wet = Math.max(a.level, b.level) - slot.sill;
    const hole = Math.min(Math.max(wet, 0) * 0.6, L.thick * 2.2) * paddle;
    parts.push(rect(slot.l, wSlot, slot.sill + L.thick * 0.35, slot.sill + L.thick * 0.35 + hole, { hue: "blue", fill: "solid", line: "none", opacity: paddle > 0 && wet > 0 ? 1 - open : 0 }));
    const group: ChildShape = { kind: "group", ...(g.id ? { id: g.id } : {}), children: parts };
    out.push(group);
    if (g.label) {
      const half = fit.measure(g.label, 12, false) / fit.scale / 2;
      const mid = (slot.l + slot.r) / 2;
      const x = L.x1 - L.x0 > 2 * half ? Math.min(Math.max(mid, L.x0 + half), L.x1 - half) : mid;
      // Two gates close together: the second name goes a line higher rather than over the first.
      const clash = lastName !== undefined && !lastName.lifted && x - half < lastName.r + pad;
      add({ kind: "text", x, y: Y(slot.top) + (up ? 1 : -1) * ((clash ? 28 : 12) / fit.scale), text: g.label, size: "small" });
      lastName = { r: x + half, lifted: clash };
    }

    const diff = a.level - b.level;
    const hiIsLeft = diff > 0;
    const [hi, lo] = hiIsLeft ? [a, b] : [b, a];
    const dir = hiIsLeft ? 1 : -1; // from the high side towards the low side
    const face = (side: "hi" | "lo") => ((side === "hi") === hiIsLeft ? slot.l : slot.r);
    const shut = 1 - open;

    // Water through an open paddle, from the high side to the low side.
    {
      const flowing = paddle > 0 && Math.abs(diff) > SAME_LEVEL && hi.level > slot.sill;
      const y0 = slot.sill + L.thick * 0.35 + Math.min(wet * 0.6, L.thick * 2.2) * paddle * 0.5;
      const reach = Math.min(L.thick * 6, (lo.r - lo.l) * 0.35);
      const drop = Math.min(L.thick * 2.5, Math.max(0, (Math.min(y0, lo.level) - lo.floor) * 0.5));
      add({ kind: "arrow", from: [face("hi") - dir * L.thick * 0.8, Y(y0)], to: [face("lo") + dir * reach, Y(Math.max(lo.floor + L.thick * 0.6, y0 - drop))], bend: 0.25 * dir * (up ? 1 : -1), hue: "blue", weight: "bold", opacity: flowing ? Math.min(1, paddle * 4) * shut : 0 });
    }

    const marks = typeof g.head === "number" ? clamp01(g.head) : g.head ? 1 : 0;
    {
      const dHi = hi.level - slot.sill;
      const dLo = Math.max(0, lo.level - slot.sill);
      const push = dHi > 0 ? Math.max(0, (dHi * dHi - dLo * dLo) / (dHi * dHi)) : 0;
      const showGap = marks > 0 && Math.abs(diff) > SAME_LEVEL ? shut * marks : 0;
      // The level the low side is short of, the gap between them, and the push of the deeper water on the gate.
      add({ kind: "line", from: [lo.l, Y(hi.level)], to: [lo.r, Y(hi.level)], tone: "muted", line: "dashed", weight: "fine", opacity: showGap });
      const gx = face("lo") + dir * L.thick * 1.6;
      add({ kind: "arrow", from: [gx, Y(lo.level)], to: [gx, Y(hi.level)], arrow: "both", tone: "warn", weight: "fine", opacity: Math.abs(diff) > L.thick * 1.2 ? shut * marks : 0 });
      const len = Math.max(Math.min(L.thick * 6, (hi.r - hi.l) * 0.4) * push, 1e-3);
      // Above the paddle's flow, so the two arrows never cross.
      const py = slot.sill + dHi * 0.68;
      add({ kind: "arrow", from: [face("hi") - dir * (L.thick * 0.6 + len), Y(py)], to: [face("hi") - dir * L.thick * 0.6, Y(py)], tone: "warn", weight: "bold", opacity: push > 0.05 ? shut * marks : 0 });
    }
  });

  out.push(...names);
  return { kind: "group", id, children: out };
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);
