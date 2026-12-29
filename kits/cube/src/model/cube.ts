/**
 * A 3×3 cube as 54 stickers. Every move is worked out by turning sticker positions in space, so
 * faces, slices, wide turns and whole-cube turns all come from one rule and can't disagree.
 *
 * Stickers are in the usual order: U1–9, R, F, D, L, B, each read left to right, top to bottom as you
 * look at that side (U with F below it, D with F above it). x is right, y is up, z is towards you.
 */
export const FACES = ["U", "R", "F", "D", "L", "B"] as const;
export type Face = (typeof FACES)[number];
/** One colour letter per sticker, named by the side it belongs to on a solved cube; "?" isn't known yet. */
export type Cube = string;
export type Vec = [number, number, number];

export const SOLVED: Cube = FACES.map((f) => f.repeat(9)).join("");
export const UNKNOWN: Cube = "?".repeat(54);
/** The usual colours, white on top and green in front. */
export const COLOUR: Record<Face, string> = { U: "white", R: "red", F: "green", D: "yellow", L: "orange", B: "blue" };

export interface Spot {
  /** Which small cube, each of -1, 0, 1. */
  at: Vec;
  /** Which way the sticker faces. */
  out: Vec;
  face: Face;
}

const across = [-1, 0, 1];
const spotsOf: Record<Face, (row: number, col: number) => Vec> = {
  U: (r, c) => [c, 1, r],
  R: (r, c) => [1, -r, -c],
  F: (r, c) => [c, -r, 1],
  D: (r, c) => [c, -1, -r],
  L: (r, c) => [-1, -r, c],
  B: (r, c) => [-c, -r, -1],
};
export const OUT: Record<Face, Vec> = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
export const SPOTS: readonly Spot[] = FACES.flatMap((face) => across.flatMap((r) => across.map((c) => ({ at: spotsOf[face](r, c), out: OUT[face], face }))));

const keyOf = (at: Vec, out: Vec) => `${at.join()}|${out.join()}`;
const indexAt = new Map(SPOTS.map((s, i) => [keyOf(s.at, s.out), i]));
/** The sticker at a place, by its small cube and the way it faces. */
export const spotIndex = (at: Vec, out: Vec): number => indexAt.get(keyOf(at, out))!;

/** One quarter turn, clockwise as seen from the positive end of the axis. `+ 0` keeps -0 out of the keys. */
function quarter([x, y, z]: Vec, axis: 0 | 1 | 2): Vec {
  if (axis === 0) return [x, z + 0, -y + 0];
  if (axis === 1) return [-z + 0, y, x + 0];
  return [y + 0, -x + 0, z];
}

export interface Turn {
  axis: 0 | 1 | 2;
  /** Which layers along the axis move. */
  layers: number[];
  /** Quarter turns clockwise seen from the positive end: 1, 2 or -1. */
  quarters: number;
}

/** axis, layers, and the direction that counts as clockwise for the named side. */
const BASE: Record<string, [0 | 1 | 2, number[], 1 | -1]> = {
  R: [0, [1], 1], L: [0, [-1], -1], U: [1, [1], 1], D: [1, [-1], -1], F: [2, [1], 1], B: [2, [-1], -1],
  r: [0, [0, 1], 1], l: [0, [-1, 0], -1], u: [1, [0, 1], 1], d: [1, [-1, 0], -1], f: [2, [0, 1], 1], b: [2, [-1, 0], -1],
  M: [0, [0], -1], E: [1, [0], -1], S: [2, [0], 1],
  x: [0, [-1, 0, 1], 1], y: [1, [-1, 0, 1], 1], z: [2, [-1, 0, 1], 1],
};

/** Splits "R U R' (F2) Rw" into plain moves. Throws, saying which bit isn't a move. */
export function parseMoves(text: string): string[] {
  const bits = text.replace(/[()[\],]/g, " ").replace(/[’‘`´]/g, "'").trim().split(/\s+/).filter(Boolean);
  return bits.map((bit) => {
    const m = /^([RLUDFB])w(2'?|'2?|)$/.exec(bit) ?? /^([RLUDFBrludfbMESxyz])(2'?|'2?|)$/.exec(bit);
    if (!m) throw new Error(`"${bit}" isn't a cube move. Use R L U D F B, M E S, wide r l u d f b, or x y z, each alone, with ' or with 2`);
    const letter = /^.w/.test(bit) ? m[1]!.toLowerCase() : m[1]!;
    return letter + (m[2]!.includes("2") ? "2" : m[2]!);
  });
}

export function turnOf(move: string): Turn {
  const [axis, layers, dir] = BASE[move[0]!]!;
  return { axis, layers, quarters: move.endsWith("2") ? 2 : move.endsWith("'") ? -dir : dir };
}

/** For each move: the sticker that lands at each place. */
const tables = new Map<string, Uint8Array>();
export function tableOf(move: string): Uint8Array {
  let table = tables.get(move);
  if (table) return table;
  const { axis, layers, quarters } = turnOf(move);
  const times = (quarters + 4) % 4;
  table = new Uint8Array(54);
  for (let i = 0; i < 54; i++) {
    let { at, out } = SPOTS[i]!;
    if (layers.includes(at[axis])) for (let t = 0; t < times; t++) [at, out] = [quarter(at, axis), quarter(out, axis)];
    table[spotIndex(at, out)] = i;
  }
  tables.set(move, table);
  return table;
}

export function applyMove(cube: Cube, move: string): Cube {
  const table = tableOf(move);
  let next = "";
  for (let i = 0; i < 54; i++) next += cube[table[i]!];
  return next;
}
export const applyMoves = (cube: Cube, moves: readonly string[]): Cube => moves.reduce(applyMove, cube);

export const inverseMove = (m: string): string => (m.endsWith("2") ? m : m.endsWith("'") ? m[0]! : m + "'");
export const inverse = (moves: readonly string[]): string[] => [...moves].reverse().map(inverseMove);

/** Runs turns of one side together: U U becomes U2, U U' nothing. */
export function tidy(moves: readonly string[]): string[] {
  const out: string[] = [];
  const count = (m: string) => (m.endsWith("2") ? 2 : m.endsWith("'") ? 3 : 1);
  for (const m of moves) {
    const last = out.at(-1);
    if (last?.[0] !== m[0]) { out.push(m); continue; }
    out.pop();
    const n = (count(last!) + count(m)) % 4;
    if (n) out.push(m[0]! + ["", "", "2", "'"][n]!);
  }
  return out;
}

/** Turning the whole cube to each of its 24 ways round: the shortest way there. */
export const HOLDS: string[][] = (() => {
  const seen = new Map<string, string[]>([[centres(SOLVED), []]]);
  const queue: [Cube, string[]][] = [[SOLVED, []]];
  for (const [cube, moves] of queue) {
    for (const m of ["x", "x'", "x2", "y", "y'", "y2", "z", "z'", "z2"]) {
      const next = applyMove(cube, m);
      if (seen.has(centres(next))) continue;
      const path = [...moves, m];
      seen.set(centres(next), path);
      queue.push([next, path]);
    }
  }
  return [...seen.values()];
})();
export function centres(cube: Cube): string {
  return [4, 13, 22, 31, 40, 49].map((i) => cube[i]).join("");
}
/** The whole-cube turns that bring these two colours to the top and the front. */
export function holdFor(cube: Cube, top: Face, front: Face): string[] {
  return HOLDS.find((h) => { const c = applyMoves(cube, h); return c[4] === top && c[22] === front; }) ?? [];
}

const CORNER_AT: Vec[] = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z] as Vec)));
const EDGE_AT: Vec[] = across.flatMap((x) => across.flatMap((y) => across.map((z) => [x, y, z] as Vec))).filter((v) => v.filter((n) => n === 0).length === 1);
/** The stickers of each piece. A corner's go clockwise as seen from outside. */
const stickers = (at: Vec): number[] => {
  const outs = ([0, 1, 2] as const).filter((a) => at[a] !== 0).map((a) => { const o: Vec = [0, 0, 0]; o[a] = at[a]; return o; });
  // x, y, z run anticlockwise around (1,1,1); each mirrored axis flips that.
  if (outs.length === 3 && at[0] * at[1] * at[2] > 0) outs.reverse();
  return outs.map((o) => spotIndex(at, o));
};
export const CORNERS: number[][] = CORNER_AT.map(stickers);
export const EDGES: number[][] = EDGE_AT.map(stickers);

/** Which piece sits where and how it's turned, or why it can't be a real cube. */
export function problem(cube: Cube): string | undefined {
  if (cube.length !== 54 || /[^URFDLB]/.test(cube)) return "Some squares have no colour yet";
  const c = centres(cube);
  if (new Set(c).size !== 6) return "Two sides have the same middle colour";
  const std = applyMoves(cube, holdFor(cube, "U", "F"));
  if (centres(std) !== "URFDLB") return "The middle colours are in an order no cube has";
  for (const f of FACES) {
    const n = [...cube].filter((x) => x === f).length;
    if (n !== 9) return `There are ${n} ${COLOUR[f]} squares, not 9`;
  }
  const place = (pieces: number[][]) => pieces.map((at) => {
    const now = at.map((i) => std[i]!);
    for (let p = 0; p < pieces.length; p++) {
      const home = pieces[p]!.map((i) => SOLVED[i]!);
      for (let t = 0; t < home.length; t++) if (home.every((h, k) => h === now[(k + t) % home.length])) return [p, t] as const;
    }
    return undefined;
  });
  const [corners, edges] = [place(CORNERS), place(EDGES)];
  if ([...corners, ...edges].some((p) => !p)) return "One piece has colours that never meet on a cube";
  const [cp, ep] = [corners.map((p) => p![0]), edges.map((p) => p![0])];
  if (new Set(cp).size !== 8 || new Set(ep).size !== 12) return "The same piece shows up twice";
  // Twist and flip are read against the up/down sticker (corners) and each edge's own first sticker: see legalSums.
  const { twist, flip } = legalSums(std);
  if (twist) return "One corner is twisted: no turns can fix that";
  if (flip) return "One edge is flipped: no turns can fix that";
  if (odd(cp) !== odd(ep)) return "Two pieces are swapped: no turns can fix that";
  return undefined;
}
const odd = (p: number[]) => { let n = 0; for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[i]! > p[j]!) n++; return n % 2; };
/** Total corner twist (mod 3) and edge flip (mod 2) of a cube held white up, green in front. */
function legalSums(cube: Cube): { twist: number; flip: number } {
  let twist = 0;
  let flip = 0;
  for (const at of CORNERS) {
    const base = at.findIndex((i) => "UD".includes(SOLVED[i]!));
    const now = at.findIndex((i) => "UD".includes(cube[i]!));
    twist += (now - base + 3) % 3;
  }
  // An edge's marked sticker: up or down colour, else front or back.
  const mark = (letters: string[]) => { const k = letters.findIndex((l) => "UD".includes(l)); return k >= 0 ? k : letters.findIndex((l) => "FB".includes(l)); };
  for (const at of EDGES) if (mark(at.map((i) => SOLVED[i]!)) !== mark(at.map((i) => cube[i]!))) flip++;
  return { twist: twist % 3, flip: flip % 2 };
}

/** Solved whichever way round it's held. */
export const isSolved = (cube: Cube): boolean => FACES.every((_, f) => new Set(cube.slice(f * 9, f * 9 + 9)).size === 1 && cube[f * 9] !== "?");
/** The same cube, however it's held. */
export const same = (a: Cube, b: Cube): boolean => a === b || HOLDS.some((h) => applyMoves(a, h) === b);
