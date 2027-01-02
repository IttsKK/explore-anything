import { applyMove, inverse, SOLVED } from "./cube.ts";
import { solveWith } from "./two-phase.ts";

/**
 * The fast solver takes about a second to get ready, so it runs in a worker and starts warming up
 * as soon as the cube is on screen. Without workers (tests) it runs here.
 */
let worker: Worker | undefined;
let next = 0;
const waiting = new Map<number, { done(moves: string): void; fail(e: Error): void }>();

export function warmUp(): void {
  if (worker || typeof Worker === "undefined") return;
  worker = new Worker(new URL("./solver.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent<{ id: number; moves?: string; error?: string }>) => {
    const ask = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if (e.data.moves !== undefined) ask?.done(e.data.moves);
    else ask?.fail(new Error(e.data.error));
  };
  // A window that won't run workers still solves, with a short pause.
  worker.onerror = () => { for (const { fail } of waiting.values()) fail(new Error("worker")); waiting.clear(); };
}

const TURNS = [..."URFDLB"].flatMap((f) => [f, `${f}2`, `${f}'`]);
/** Every cube up to three turns away, with the turns that get there. */
function around(cube: string): Map<string, string[]> {
  const found = new Map<string, string[]>([[cube, []]]);
  let edge = [cube];
  for (let n = 0; n < 3; n++) {
    const further: string[] = [];
    for (const from of edge) for (const turn of TURNS) {
      const to = applyMove(from, turn);
      if (found.has(to)) continue;
      found.set(to, [...found.get(from)!, turn]);
      further.push(to);
    }
    edge = further;
  }
  return found;
}
let home: Map<string, string[]> | undefined;
/** The shortest way, when it's six turns or fewer. The fast solver takes the first way it finds, which can be 15 turns for a cube one turn away. */
export function nearby(cube: string): string[] | undefined {
  home ??= around(SOLVED);
  let best: string[] | undefined;
  for (const [at, turns] of around(cube)) {
    const back = home.get(at);
    if (back && (!best || turns.length + back.length < best.length)) best = [...turns, ...inverse(back)];
  }
  return best;
}

/** At most 22 turns to solve a cube held white up, green in front. */
export async function solveStandard(cube: string): Promise<string[]> {
  const short = nearby(cube);
  if (short) return short;
  warmUp();
  const ask = () => new Promise<string>((done, fail) => { waiting.set(++next, { done, fail }); worker!.postMessage({ id: next, cube }); });
  const moves = worker ? await ask().catch(() => solveWith(cube)) : solveWith(cube);
  return moves.trim().split(/\s+/).filter(Boolean);
}
