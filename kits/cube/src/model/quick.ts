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

/** At most 22 turns to solve a cube held white up, green in front. */
export async function solveStandard(cube: string): Promise<string[]> {
  warmUp();
  const ask = () => new Promise<string>((done, fail) => { waiting.set(++next, { done, fail }); worker!.postMessage({ id: next, cube }); });
  const moves = worker ? await ask().catch(() => solveWith(cube)) : solveWith(cube);
  return moves.trim().split(/\s+/).filter(Boolean);
}
