import { SOLVED, UNKNOWN, type Cube, type Face } from "../model/cube.ts";
import type { Stage } from "../stage/stage.ts";

/** Only the middles known: where filling it in by hand starts. */
const BLANK = [...SOLVED].map((c, i) => (i % 9 === 4 ? c : "?")).join("");

/** A cube whose colours are being put in by hand, for when there's no camera. */
export class Painting {
  cube = $state<Cube>(UNKNOWN);
  brush = $state<Face>("U");

  start(stage: Stage | undefined): void {
    this.cube = BLANK;
    stage?.set(BLANK);
    stage?.ask([]);
  }
  tap(stage: Stage, i: number): void {
    if (i % 9 === 4) { this.brush = this.cube[i] as Face; return; }
    // The same colour again clears it.
    this.cube = this.cube.slice(0, i) + (this.cube[i] === this.brush ? "?" : this.brush) + this.cube.slice(i + 1);
    stage.set(this.cube);
  }
}
