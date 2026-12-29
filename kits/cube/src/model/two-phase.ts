import Cube from "cubejs";

let ready = false;
/** Kociemba's two-phase solver (cubejs, MIT). The first call builds its tables. */
export function solveWith(cube: string): string {
  if (!ready) Cube.initSolver();
  ready = true;
  return Cube.fromString(cube).solve();
}
