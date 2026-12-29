import { FACES, SPOTS, type Cube, type Face } from "../src/model/cube.ts";
import type { Picture } from "../src/scan/picture.ts";
import { FOCAL, type Pose } from "./pose.ts";

/**
 * What a webcam would see of a cube on its way from one pose to another: rounded tiles, blur from the
 * turning, uneven light, a shine, noise, a busy room and fingers.
 */
export interface Room {
  light: number[];
  noise: number;
  /** One piece of plastic for each colour, with no black between. */
  stickerless: boolean;
  /** And no line where two squares meet, only a notch at their corners: neighbours of one colour run together. */
  seamless?: boolean;
  /** Where on the cube, x y z and how big. */
  fingers: number[][];
  /** The same number gives the same room behind. */
  scene: number;
  shine: number;
  random(): number;
}
const PAINT: Record<Face, number[]> = { U: [238, 238, 235], R: [190, 25, 40], F: [0, 155, 75], D: [248, 215, 20], L: [252, 110, 15], B: [0, 75, 185] };
/** Which sticker is at a place, by the way it faces and its small cube: looked up, as this runs for every pixel. */
const STICKER = new Int8Array(2 * 3 * 27);
const slot = (axis: number, sign: number, at: number[]) => ((sign > 0 ? 3 : 0) + axis) * 27 + (at[0]! + 1) * 9 + (at[1]! + 1) * 3 + at[2]! + 1;
SPOTS.forEach((s, i) => { const axis = s.out.findIndex(Boolean); STICKER[slot(axis, s.out[axis]!, s.at)] = i; });
const from = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** The room behind the cube, and how brightly each side is lit. The same for a whole film, so it's made once. */
let made: { key: string; room0: Float64Array; shade: number[] } | undefined;
function behind(scene: number, W: number) {
  const key = `${scene} ${W}`;
  if (made?.key === key) return made;
  const any = from(scene);
  const blobs = Array.from({ length: 14 }, () => [any() * W, any() * W, 15 + any() * 70, any() * 200 + 30, any() * 190 + 30, any() * 180 + 30]);
  const shade = [0.95 + any() * 0.12, 0.62 + any() * 0.3, 0.75 + any() * 0.25];
  const room0 = new Float64Array(W * W * 3);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    let col = [150 + x * 0.1, 140 + y * 0.08, 128];
    for (const [bx, by, r, ...c] of blobs) if (Math.abs(x - bx!) < r! && Math.abs(y - by!) < r! * 0.8) col = c;
    for (let c = 0; c < 3; c++) room0[(y * W + x) * 3 + c] = col[c]!;
  }
  return (made = { key, room0, shade });
}

export function film(cube: Cube, a: Pose, b: Pose, room: Room, W = 400): Picture {
  const raw = new Float64Array(W * W * 3);
  const { room0, shade } = behind(room.scene, W);
  // The start and the end of the time the shutter is open.
  for (const k of [0, 1]) {
    const p = k ? b : a;
    const f = FOCAL * p.lens * W;
    const T = p.turn;
    const loc = (v: number[]) => [0, 1, 2].map((c) => T[0][c]! * v[0]! + T[1][c]! * v[1]! + T[2][c]! * v[2]!);
    const O = loc([(-p.x * p.far) / (FOCAL * p.lens), (p.y * p.far) / (FOCAL * p.lens), p.far]);
    // Nothing of the cube is further from its middle than a corner.
    const [mx, my, reach] = [W * (0.5 + p.x), W * (0.5 + p.y), (f * 2.7) / (p.far - 2.6)];
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      let col: number[] | undefined;
      if ((x - mx) ** 2 + (y - my) ** 2 > reach * reach) { for (let c = 0; c < 3; c++) raw[(y * W + x) * 3 + c]! += (room0[(y * W + x) * 3 + c]! * room.light[c]!) / 2; continue; }
      const [dx, dy] = [(x + 0.5 - W / 2) / f, -(y + 0.5 - W / 2) / f];
      const D = [T[0][0] * dx + T[1][0] * dy - T[2][0], T[0][1] * dx + T[1][1] * dy - T[2][1], T[0][2] * dx + T[1][2] * dy - T[2][2]];
      let [near, ax, far] = [-1e9, -1, 1e9];
      for (let c = 0; c < 3; c++) {
        const [t1, t2] = [(-1.5 - O[c]!) / D[c]!, (1.5 - O[c]!) / D[c]!];
        if (Math.min(t1, t2) > near) [near, ax] = [Math.min(t1, t2), c];
        far = Math.min(far, Math.max(t1, t2));
      }
      if (near < far) {
        const h = O.map((v, c) => v + D[c]! * near);
        const at = h.map((v, c) => (c === ax ? Math.sign(v) : Math.max(-1, Math.min(1, Math.round(v)))));
        const i = STICKER[slot(ax, h[ax]!, at)]!;
        const uv = h.map((v, c) => (c === ax ? 0 : Math.abs(v - at[c]!))).filter((_, c) => c !== ax);
        const E = room.stickerless ? 0.475 : 0.43;
        const inTile = Math.hypot(Math.max(0, uv[0]! - (E - 0.13)), Math.max(0, uv[1]! - (E - 0.13))) < 0.13;
        const paint = PAINT[cube[i] as Face];
        const sh = shade[ax]! * (1 - 0.05 * Math.abs(h[(ax + 1) % 3]!));
        const notch = Math.min(uv[0]!, uv[1]!) > E - 0.05;
        col = inTile || (room.seamless && !notch) ? paint.map((v) => v * sh) : room.stickerless ? paint.map((v) => v * sh * 0.42) : [26, 26, 28];
        // The maker's name, on the white middle.
        if (inTile && i % 9 === 4 && cube[i] === FACES[0] && uv[0]! < 0.22 && uv[1]! < 0.1) col = [40, 40, 60];
        const g = room.shine * Math.exp(-((x - W * 0.46) ** 2 + (y - W * 0.42) ** 2) / 500);
        col = col.map((v) => v + (255 - v) * g);
        for (const [fx, fy, fz, r] of room.fingers) if ((h[0]! - fx!) ** 2 + (h[1]! - fy!) ** 2 + (h[2]! - fz!) ** 2 < r! ** 2) col = [205, 150, 120];
      }
      for (let c = 0; c < 3; c++) raw[(y * W + x) * 3 + c]! += ((col ? col[c]! : room0[(y * W + x) * 3 + c]!) * room.light[c]!) / 2;
    }
  }
  // A soft lens: each pixel with its neighbours, across and then down.
  const N = W * W * 3;
  const soft = (from: Float64Array, step: number) => { const to = new Float64Array(N); for (let i = 0; i < N; i++) to[i] = (from[i]! + (from[i - step] ?? from[i]!) + (from[i + step] ?? from[i]!)) / 3; return to; };
  const seen = soft(soft(raw, 3), W * 3);
  const data = new Uint8ClampedArray(W * W * 4).fill(255);
  for (let i = 0, k = 0; i < N; i += 3, k += 4) for (let c = 0; c < 3; c++) data[k + c] = seen[i + c]! + (room.random() + room.random() - 1) * room.noise;
  return { data, width: W, height: W };
}
