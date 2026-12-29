import { SOLVED } from "./cube.ts";
import { solveWith } from "./two-phase.ts";

solveWith(SOLVED);
addEventListener("message", (e: MessageEvent<{ id: number; cube: string }>) => {
  try {
    postMessage({ id: e.data.id, moves: solveWith(e.data.cube) });
  } catch (error) {
    postMessage({ id: e.data.id, error: String(error) });
  }
});
