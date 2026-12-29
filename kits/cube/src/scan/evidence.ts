import { FACES, type Cube, type Face } from "../model/cube.ts";
import { bestCube } from "./pieces.ts";

/** How badly a cube fits what was seen, all told. */
export const total = (cube: Cube, squares: number[][]): number => [...cube].reduce((n, c, i) => n + squares[i]![FACES.indexOf(c as Face)]!, 0);
/** A colour it can't be. */
const NEVER = 1e5;

/** Squares that could as well be another colour: the next best cube, with something else there, fits nearly as well. */
export function doubtful(cube: Cube, squares: number[][], clear: number[]): number[] {
  const least = total(cube, squares);
  return [...cube].flatMap((c, i) => {
    if (i % 9 === 4) return [];
    const mine = squares[i]![FACES.indexOf(c as Face)]!;
    const next = Math.min(...squares[i]!.filter((_, k) => FACES[k] !== c));
    if (next >= NEVER || (clear[i]! > 0.6 && next - mine > 90)) return [];
    return total(bestCube(squares.map((row, k) => (k === i ? row.map((v, f) => (FACES[f] === c ? NEVER : v)) : row))), squares) - least < 110 ? [i] : [];
  });
}

/**
 * What the camera saw of every square, kept after the scan. When the learner says what one square is,
 * the rest is worked out again round that, so one answer usually puts its neighbours right too.
 */
export class Evidence {
  cube: Cube;
  /** Squares to ask about, the one that matters most first. */
  doubt: number[];
  private squares: number[][];
  private clear: number[];
  private told = new Map<number, Face>();
  /** How things stood before each answer, so one can be taken back. */
  private past: { squares: number[][]; cube: Cube; told: Map<number, Face>; doubt: number[] }[] = [];
  /** `squares`: for each of 54, how badly each colour fits. `clear`: how plainly each was seen, 0 to 1. */
  constructor(squares: number[][], clear: number[]) {
    this.clear = clear;
    this.squares = squares.map((row) => [...row]);
    this.cube = bestCube(this.squares);
    this.doubt = this.ask();
  }
  private ask(): number[] {
    const bad = (i: number) => this.squares[i]![FACES.indexOf(this.cube[i] as Face)]!;
    const odd = [...this.cube].flatMap((_, i) => (i % 9 !== 4 && bad(i) > 200 ? [i] : []));
    return [...new Set([...doubtful(this.cube, this.squares, this.clear), ...odd])].filter((i) => !this.told.has(i)).sort((a, b) => bad(b) - bad(a));
  }
  /** Colours this square might be, likeliest first. */
  likely(i: number): Face[] {
    const by = FACES.map((f) => { const with_ = this.pinned(i, f); return { f, cost: total(bestCube(with_), with_) }; }).sort((a, b) => a.cost - b.cost);
    return by.filter((b, n) => n < 2 || (n < 3 && b.cost < by[0]!.cost + 400)).map((b) => b.f);
  }
  private pinned(i: number, f: Face): number[][] { return this.squares.map((row, k) => (k === i ? row.map((_, c) => (FACES[c] === f ? 0 : NEVER)) : row)); }
  /** The learner says what this square is. False if no real cube has all they've said. */
  tell(i: number, f: Face): boolean {
    const squares = this.pinned(i, f);
    const cube = bestCube(squares);
    if (total(cube, squares) >= NEVER) return false;
    this.past.push({ squares: this.squares, cube: this.cube, told: new Map(this.told), doubt: this.doubt });
    this.squares = squares;
    this.cube = cube;
    this.told.set(i, f);
    this.doubt = this.ask();
    return true;
  }
  /** Takes the last answer back. False when there isn't one. */
  undo(): boolean {
    const before = this.past.pop();
    if (before) Object.assign(this, before);
    return Boolean(before);
  }
}
