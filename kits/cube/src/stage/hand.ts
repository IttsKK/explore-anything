import * as THREE from "three";
import { turnOf, type Vec } from "../model/cube.ts";
import { AXES } from "./pieces.ts";

/** A square on the cube: which small cube, and the way it faces. */
export interface Touch { at: Vec; out: Vec }
/** The layer a finger is turning. `dir`: the way on screen that turns it on; `gain`: quarter turns per pixel. */
export interface Layer { axis: 0 | 1 | 2; layer: number; dir: THREE.Vector2; gain: number }

const LETTER: Record<string, string> = { "0,1": "R", "0,0": "M", "0,-1": "L", "1,1": "U", "1,0": "E", "1,-1": "D", "2,1": "F", "2,0": "S", "2,-1": "B" };
/** The name of a turn made by hand. */
export function nameOf(axis: 0 | 1 | 2, layer: number, quarters: number): string | undefined {
  const q = ((quarters % 4) + 4) % 4;
  if (!q) return undefined;
  const letter = LETTER[`${axis},${layer}`]!;
  const same = turnOf(letter).quarters;
  return q === 2 ? letter + "2" : letter + ((q === 1) === (same === 1) ? "" : "'");
}

/** The square under the pointer, from the shape of the whole cube: gaps between pieces count too. */
export function touch(e: PointerEvent, canvas: HTMLCanvasElement, camera: THREE.Camera, body: THREE.Object3D): Touch | undefined {
  const box = canvas.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
  body.updateWorldMatrix(true, false);
  const back = body.matrixWorld.clone().invert();
  const r = ray.ray.clone().applyMatrix4(back);
  const p = r.intersectBox(new THREE.Box3(new THREE.Vector3(-1.5, -1.5, -1.5), new THREE.Vector3(1.5, 1.5, 1.5)), new THREE.Vector3());
  if (!p) return undefined;
  const v = [p.x, p.y, p.z];
  const axis = v.reduce((m, x, i) => (Math.abs(x) > Math.abs(v[m]!) ? i : m), 0);
  const out: Vec = [0, 0, 0];
  out[axis] = Math.sign(v[axis]!);
  const at = v.map((x, i) => (i === axis ? out[axis]! : Math.max(-1, Math.min(1, Math.round(x))) + 0)) as Vec;
  return { at, out };
}

/** Which layer a drag from this square means: the way across the side that it follows best. */
export function layerFor(spot: Touch, drag: THREE.Vector2, canvas: HTMLCanvasElement, camera: THREE.Camera, body: THREE.Object3D): Layer | undefined {
  const box = canvas.getBoundingClientRect();
  const flat = (v: THREE.Vector3) => { const p = body.localToWorld(v.clone()).project(camera); return new THREE.Vector2((p.x * box.width) / 2, (-p.y * box.height) / 2); };
  const from = new THREE.Vector3(...spot.at);
  const start = flat(from);
  let best: (Layer & { score: number }) | undefined;
  for (const along of [0, 1, 2] as const) {
    if (spot.out[along]) continue;
    const way = AXES[along]!;
    const seen = flat(from.clone().add(way)).sub(start);
    const score = Math.abs(seen.clone().normalize().dot(drag.clone().normalize()));
    if (best && best.score >= score) continue;
    // Pushing this side along `way` spins the cube about out × way.
    const spin = new THREE.Vector3(...spot.out).cross(way);
    const axis = ([0, 1, 2] as const).find((k) => Math.abs(spin.getComponent(k)) > 0.5)!;
    best = { axis, layer: spot.at[axis], dir: seen.clone().normalize().multiplyScalar(Math.sign(spin.getComponent(axis))), gain: 1 / (seen.length() * 1.9), score };
  }
  return best;
}
