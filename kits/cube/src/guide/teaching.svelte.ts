import { applyMoves, type Cube } from "../model/cube.ts";
import type { Task } from "../model/task.ts";
import { introFor, lessonFor, type Beat } from "../model/teach.ts";
import type { Stage } from "../stage/stage.ts";

/**
 * Shows how a stage works before they try it. With a cube to work on: the goal, their own first piece, then
 * that piece's real turns, done together. Without one: an example, and it says so.
 */
export class Teaching {
  stage = $state("");
  beats = $state.raw<Beat[]>([]);
  i = $state(0);
  /** Turns of this step made so far. */
  made = $state(0);
  /** Not their cube. */
  example = $state(false);
  /** Doing the first piece together, on their cube. */
  leading = $state(false);
  /** Stages they've been through in this lesson, or said they know, so they needn't come up again by themselves. */
  private led: () => string[];
  private save: (led: string[]) => void;
  constructor(led: () => string[], save: (led: string[]) => void) { [this.led, this.save] = [led, save]; }
  knows(stage: string): boolean { return this.led().includes(stage); }
  /** The second piece is theirs to work out, a step at a time, with the turns to check against. Then they're on their own. */
  hinted(stage: string): boolean { return this.led().includes(`${stage}, hints`); }
  weaned(stage: string): void { if (stage && !this.hinted(stage)) this.save([...this.led(), `${stage}, hints`]); }
  private learnt(stage: string): void { if (!this.knows(stage)) this.save([...this.led(), stage]); }
  /** The first piece goes on being done together, or that's it done. */
  lead(on: boolean): void { if (this.leading && !on) this.learnt(this.stage); this.leading = on; }
  /** Which showing this is, so a step left behind stops turning. */
  private run = 0;

  get on(): boolean { return this.beats.length > 0; }
  get beat(): Beat { return this.beats[this.i]!; }
  get last(): boolean { return this.i === this.beats.length - 1; }

  /** `cube`: the one they're holding, when it's known. */
  start(name: string, stage: Stage | undefined, cube: Cube | undefined, task: Task): void {
    this.leading = false;
    this.example = cube === undefined;
    [this.stage, this.beats] = [name, cube === undefined ? lessonFor(name) : introFor(name, cube, task)];
    void this.show(0, stage);
  }
  async show(i: number, stage: Stage | undefined): Promise<void> {
    const run = ++this.run;
    const from = this.on ? this.beats[i]! : undefined;
    [this.i, this.made] = [i, 0];
    if (!stage || !from) return;
    stage.hurry();
    stage.point(undefined);
    if (stage.shown !== from.cube) stage.set(from.cube, true);
    // On their own cube every square has its colour, so the rest goes quiet round the piece.
    stage.find(this.example || from.cube.includes("?") ? [] : from.find ?? []);
    stage.ask(from.moves.length ? [] : from.find ?? []);
    if (from.peek) {
      stage.face("home");
      await new Promise((r) => setTimeout(r, 900));
      if (run !== this.run) return;
      stage.face(from.under ? "under" : "home", from.round);
      await new Promise((r) => setTimeout(r, 3200));
      if (run === this.run) stage.face("home");
      return;
    }
    stage.face(from.under ? "under" : "home", from.round);
    if (!from.moves.length) return;
    // Long enough to start reading before it moves.
    await new Promise((r) => setTimeout(r, 650));
    for (let k = 0; k < from.moves.length; k++) {
      if (run !== this.run) return;
      stage.point(from.moves[k]);
      if (k < 4) await new Promise((r) => setTimeout(r, 260));
      if (run !== this.run) return;
      await stage.turn(from.moves[k]!, from.moves.length > 5 ? 380 : 620);
      if (run === this.run) this.made = k + 1;
    }
  }
  /** What the cube looks like when this step is over. */
  get after(): Cube { return applyMoves(this.beat.cube, this.beat.moves); }
  /** `seen`: that's the whole of it. Not when their first piece is still to be done together. */
  end(stage: Stage | undefined, seen = true): void {
    this.run++;
    if (seen) this.learnt(this.stage);
    this.beats = [];
    stage?.hurry();
    stage?.point(undefined);
    stage?.ask([]);
    stage?.face("home");
  }
}
