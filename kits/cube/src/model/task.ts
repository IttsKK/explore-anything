import { applyMove, applyMoves, COLOUR, CORNERS, EDGES, FACES, holdFor, OUT, spotIndex, SPOTS, tidy, type Cube, type Face, type Vec } from "./cube.ts";

/** One thing to do, with why: a handful of turns the learner can follow as one idea. */
export interface Part {
  /** Counted through stagesOf(method); none for a quick solve or getting ready. */
  stage?: number;
  title: string;
  why: string;
  moves: string[];
  /** What this part is a step towards, for someone trying it themselves first. */
  task?: Task;
  /** There's something to look at and pick before its turns. `in`: which turns put a pair in. */
  look?: "see" | "in";
}

/** Something to get done on the cube, told by what it should look like after: how is up to them. */
export interface Task {
  title: string;
  say: string;
  /** The same for a cube whose squares aren't known just now, when that changes what to say. */
  blind?: string;
  /** The pieces it's about, by their colours. */
  find: string[][];
  /** The turns people learn for it, when there are any. */
  pattern?: string;
  /** Pieces that are home once it's done, by their colours. */
  home: string[][];
  /** What else has to be true. */
  also?: "cross" | "placed";
}
export class Session {
  parts: Part[] = [];
  private now: string[] = [];
  cube: Cube;
  task: Task | undefined;
  constructor(cube: Cube) { this.cube = cube; }
  go(moves: readonly string[] | string): void {
    for (const m of typeof moves === "string" ? moves.split(" ").filter(Boolean) : moves) {
      this.cube = applyMove(this.cube, m);
      this.now.push(m);
    }
  }
  part(stage: number | undefined, title: string, why: string, run: () => void, look?: Part["look"]): void {
    this.now = [];
    run();
    const moves = tidy(this.now);
    if (moves.length) this.parts.push({ ...(stage ? { stage } : {}), title, why, moves, ...(this.task && { task: this.task }), ...(look && { look }) });
  }
  at(place: Vec, side: Face): string { return this.cube[spotIndex(place, OUT[side])]!; }
  centre(side: Face): Face { return this.cube[FACES.indexOf(side) * 9 + 4] as Face; }
}

export const name = (f: string) => COLOUR[f as Face];
export const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
export const SIDES = ["F", "R", "B", "L"] as const;
export const Y = [[], ["y"], ["y2"], ["y'"]];
export const TOP = [[], ["U"], ["U2"], ["U'"]];

/** The colours home for this piece while it's held as now. */
export const homeOf = (cube: Cube, at: number[]) => at.map((i) => cube[FACES.indexOf(SPOTS[i]!.face) * 9 + 4]!);
export const settled = (cube: Cube, at: number[]) => homeOf(cube, at).every((c, k) => cube[at[k]!] === c);

export const bottomEdges = EDGES.filter((at) => at.some((i) => SPOTS[i]!.face === "D"));
export const middleEdges = EDGES.filter((at) => at.every((i) => SPOTS[i]!.at[1] === 0));
export const topEdges = EDGES.filter((at) => at.some((i) => SPOTS[i]!.face === "U"));
export const bottomCorners = CORNERS.filter((at) => at.some((i) => SPOTS[i]!.face === "D"));
export const topCorners = CORNERS.filter((at) => at.some((i) => SPOTS[i]!.face === "U"));

/** Everything home below the top layer, and these too. */
export const homes = (cube: Cube, also: string[][] = []): string[][] => [...[...bottomEdges, ...bottomCorners, ...middleEdges].filter((at) => settled(cube, at)).map((at) => homeOf(cube, at)), ...also];
export const pieceOf = (cube: Cube, want: string[]) => (want.length === 3 ? CORNERS : EDGES).find((at) => sameSet(at.map((i) => cube[i]!), want))!;
/** Where a piece's squares are now. */
export const spotsOf = (cube: Cube, want: string[]): number[] => pieceOf(cube, want);
/** Pieces that should be home by the end of this task and aren't. */
export const away = (cube: Cube, task: Task): string[][] => task.home.filter((want) => !settled(cube, pieceOf(cube, want)));
/** Whether a cube has got there, however it's held and however it was done. */
export function reached(cube: Cube, task: Task): boolean {
  if (away(cube, task).length) return false;
  // The last layer is judged yellow up.
  const c = applyMoves(cube, holdFor(cube, "D", "F"));
  if (task.also === "cross") return topEdges.every((at) => c[at.find((i) => SPOTS[i]!.face === "U")!] === "D");
  if (task.also === "placed") return topCorners.every((at) => sameSet(at.map((i) => c[i]!), homeOf(c, at)));
  return true;
}
export const FRONT_RIGHT_TOP: Vec = [1, 1, 1];
export const FRONT_RIGHT_LOW: Vec = [1, -1, 1];
export const colours = (s: Session, at: Vec): string[] => SPOTS.flatMap((p, i) => (p.at.join() === at.join() ? [s.cube[i]!] : []));
export const wantedLow = (s: Session) => [s.centre("D"), s.centre("F"), s.centre("R")];
export const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
/** The gap at front right, held as now: the corner and the edge that belong in it. */
export const slotCorner = () => bottomCorners.find((b) => SPOTS[b[0]!]!.at.join() === FRONT_RIGHT_LOW.join())!;
export const slotEdge = () => middleEdges.find((e) => SPOTS[e[0]!]!.at.join() === "1,0,1")!;
