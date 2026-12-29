import * as THREE from "three";
import type { Turn } from "../model/cube.ts";
import { ARROW } from "./palette.ts";
import { AXES, QUARTER } from "./pieces.ts";

/**
 * A band that wraps the turning layer across the two sides of it that show, with its head where the
 * layer is going. Every turn, of any layer, is drawn the same way.
 */
export function arrowFor(turn: Turn): THREE.Group {
  const { axis, layers, quarters } = turn;
  // Around the axis, an angle; the two sides in view for each: top and front, front and right, top and right.
  const [u, v] = [AXES[(axis + 1) % 3]!, AXES[(axis + 2) % 3]!];
  const middle = layers.reduce((a, b) => a + b, 0) / layers.length;
  const R = 1.585;
  // A rounded square seen from the axis: sides near R, corners eased.
  const at = (a: number, lift = 0) => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const n = 14;
    const r = (R + lift) / (Math.abs(c) ** n + Math.abs(s) ** n) ** (1 / n);
    return new THREE.Vector3().addScaledVector(u, c * r).addScaledVector(v, s * r).addScaledVector(AXES[axis]!, middle);
  };
  // Both visible sides point along +u and +v, so the arc runs from past one to past the other.
  const [lo, hi] = [-0.5, QUARTER + 0.5];
  const forward = quarters < 0;
  const wide = layers.length === 3 ? 0.5 : layers.length === 2 ? 0.34 : 0.22;
  const group = new THREE.Group();
  const heads = Math.abs(quarters) === 2 ? 2 : 1;
  const HEAD = 0.27;
  const strip = (grow: number, lift: number, colour: string, over: number) => {
    const pos: number[] = [];
    const index: number[] = [];
    const across = AXES[axis]!;
    const put = (a: number, half: number) => {
      const p = at(forward ? a : hi + lo - a, lift);
      for (const s of [-1, 1]) { const q = p.clone().addScaledVector(across, s * half); pos.push(q.x, q.y, q.z); }
    };
    const start = lo - grow * 0.3;
    const tip = hi + grow * 0.6;
    const from = hi - HEAD * heads;
    const N = 40;
    for (let i = 0; i <= N; i++) put(start + (from + 0.02 - start) * (i / N), wide / 2 + grow);
    for (let i = 0; i < N; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    for (let h = 0; h < heads; h++) {
      const a = from + h * HEAD - grow * 0.35;
      const b = h === heads - 1 ? tip : a + HEAD + grow * 0.6;
      const base = pos.length / 3;
      const M = 12;
      for (let i = 0; i <= M; i++) put(a + (b - a) * (i / M), (wide * 1.2 + grow * 1.7) * (1 - i / M));
      for (let i = 0; i < M; i++) { const k = base + i * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    // It only ever crosses sides in view, so it lies on top of them however it sways.
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: colour, side: THREE.DoubleSide, depthTest: false, transparent: true }));
    mesh.renderOrder = over;
    return mesh;
  };
  group.add(strip(0.05, 0, ARROW.edge, 1), strip(0, 0.02, ARROW.fill, 2));
  return group;
}
