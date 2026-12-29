import type { Leg } from "../model/legs.ts";
import { reached, type Task } from "../model/task.ts";
import { isWhole } from "../model/words.ts";
import { saveCube } from "../stage/look.ts";
import type { Stage } from "../stage/stage.ts";
import type { Journey } from "./journey.svelte.ts";
import type { GuideState } from "./spec.ts";
import type { Teaching } from "./teaching.svelte.ts";

/** How long a turn on screen takes, for each speed. */
export const MS = [900, 460, 210] as const;

interface Around {
  j: Journey;
  lesson: Teaching;
  stage(): Stage | undefined;
  theirs(): boolean;
  speed(): number;
  state(): GuideState;
  keep(patch: Partial<GuideState>, summary?: string): void;
}

/** The piece being worked on, and the step of it they've just tried, checked against the cube on screen. */
export class Attempt {
  /** What they're working on, until the cube shows it's done, however they get there. */
  task = $state.raw<Task | undefined>();
  /** The stage the task is from: once it's done, the plan has already gone on to the next. */
  stage = $state("");
  /** They asked for this one's turns. */
  shown = $state(false);
  /** Showing what the task ends up looking like. */
  ahead = $state(false);
  note = $state("");
  /** The note says something went right. */
  good = $state(false);
  /** They asked what to look at for this step. */
  nudge = $state(false);
  /** The cube on screen is part way through a turn. */
  moving = $state(false);
  /** A step they worked out, played on the cube on screen to check theirs against. `differs`: theirs came out another way. */
  checking = $state.raw<{ leg: Leg; task: Task; stage: string; at: number; differs?: boolean } | undefined>();

  private a: Around;
  constructor(around: Around) { this.a = around; }

  forget(): void { this.task = this.checking = undefined; this.nudge = this.shown = this.ahead = false; }
  /** On to the cube after this many of the plan's turns. */
  settle(at: number, summary?: string): void {
    const { j, keep, theirs, state, stage } = this.a;
    j.at = at;
    keep({ at }, summary);
    if (theirs()) saveCube(j.now);
    if (j.done && (j.solved || state().goal === "pattern")) stage()?.celebrate();
  }
  /** Plays the turns of the step they've just worked out, so they can see whether theirs matches. */
  async check(leg: Leg | undefined): Promise<void> {
    const [{ j, speed }, stage] = [this.a, this.a.stage()];
    if (!leg || !this.task || !stage || this.moving) return;
    this.note = "";
    this.ahead = this.nudge = false;
    this.checking = { leg, task: this.task, stage: this.stage, at: j.at };
    this.moving = true;
    for (const m of leg.moves) {
      if (!this.checking) break;
      stage.point(m);
      await stage.turn(m, MS[speed() as 0 | 1 | 2]);
      if (this.checking) this.settle(j.at + 1);
    }
    this.moving = false;
    // How it's held needs no comparing.
    if (this.checking && leg.moves.every(isWhole)) this.checking = undefined;
  }
  matched(): void {
    const { j, lesson, keep, state } = this.a;
    const c = this.checking!;
    this.checking = undefined;
    this.good = true;
    if (!reached(j.now, c.task)) return;
    lesson.weaned(c.stage);
    keep({ alone: state().alone + 1 }, `Worked out "${c.task.title}" with hints`);
    this.note = `${c.task.title}: done.${this.stage === c.stage ? " The next one is all yours." : ""}`;
  }
  /** Back to the piece the step was for, wherever the plan has got to since. */
  resume(): number {
    const c = this.checking!;
    this.checking = undefined;
    [this.task, this.stage] = [c.task, c.stage];
    return c.at;
  }
  /** Not quite: they'd rather see how theirs differs first. */
  differs(): void { this.checking = { ...this.checking!, differs: true }; }
  /** Theirs came out another way: back to before that step, with its turns to follow. */
  redo(): void {
    this.settle(this.resume());
    this.shown = true;
    this.good = false;
    this.note = "Undo what you turned, so yours looks like this again. Then follow these.";
  }
}
