import type { Cube } from "../model/cube.ts";
import type { Look } from "../model/looks.ts";
import type { Task } from "../model/task.ts";
import { saveCube } from "../stage/look.ts";
import type { Stage } from "../stage/stage.ts";
import type { Journey } from "./journey.svelte.ts";
import type { GuideState } from "./spec.ts";

/** How long a turn on screen takes, for each speed. */
export const MS = [900, 460, 210] as const;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Around {
  j: Journey;
  stage(): Stage | undefined;
  theirs(): boolean;
  state(): GuideState;
  keep(patch: Partial<GuideState>, summary?: string): void;
}

/** The piece being worked on, and what they've picked for it. */
export class Attempt {
  /** What they're working on, until the cube shows it's done, however they get there. */
  task = $state.raw<Task | undefined>();
  /** The stage the task is from: once it's done, the plan has already gone on to the next. */
  stage = $state("");
  note = $state("");
  /** The note says something went right. */
  good = $state(false);
  /** The cube on screen is part way through a turn. */
  moving = $state(false);
  /** Where on the plan what's picked below belongs: a cube and a turn. */
  private where = $state("");
  /** Picked here, and not it. */
  private out = $state.raw<string[]>([]);
  /** 1: they've asked what to look at. */
  private help = $state(0);
  private answered = $state("");
  /** The turns they picked, being tried on the cube. */
  trying = $state("");

  private a: Around;
  constructor(around: Around) { this.a = around; }

  forget(): void { this.task = undefined; this.answered = this.where = ""; }
  /** On to the cube after this many of the plan's turns. */
  settle(at: number, summary?: string): void {
    const { j, keep, theirs, state, stage } = this.a;
    j.at = at;
    keep({ at }, summary);
    if (theirs()) saveCube(j.now);
    if (j.done && (j.solved || state().goal === "pattern")) stage()?.celebrate();
  }

  private here(cube: Cube, at: number): string { return `${at}:${cube}`; }
  /** Whether there's still something to pick here. */
  open(cube: Cube, at: number): boolean { return this.answered !== this.here(cube, at); }
  /** Back to picking, from the turns. Says whether there was anything to go back to. */
  reopen(): boolean { const was = this.answered === this.here(this.a.j.now, this.a.j.at); if (was) { this.answered = ""; this.note = ""; } return was; }
  wrong(cube: Cube, at: number): string[] { return this.where === this.here(cube, at) ? this.out : []; }
  helped(cube: Cube, at: number): boolean { return this.where === this.here(cube, at) && this.help > 0; }

  /** They picked one. Turns that aren't it are made on the cube, so they see where the pair ends up, and taken back. */
  async pick(look: Look, id: string): Promise<void> {
    const { j, keep, state } = this.a;
    const stage = this.a.stage();
    if (this.moving || !this.task) return;
    const key = this.here(j.now, j.at);
    if (this.where !== key) [this.where, this.out, this.help] = [key, [], 0];
    const name = look.sights?.find((s) => s.id === look.right)?.name ?? look.right;
    if (id === look.right) {
      const alone = !this.out.length && !this.help;
      [this.answered, this.note, this.good] = [key, look.yes, true];
      keep({ ...(alone && { alone: state().alone + 1 }) }, `${this.task.title}: picked "${name}" ${alone ? "first time" : this.help ? "with help" : "after a wrong one"}`);
      return;
    }
    const way = look.ways?.find((w) => w.id === id);
    this.note = "";
    if (way && stage) {
      this.moving = true;
      this.trying = id;
      for (const m of way.moves) await stage.turn(m, 480);
      await wait(900);
      if (j.now && key === this.here(j.now, j.at)) for (const m of [...way.moves].reverse()) await stage.turn(m.endsWith("2") ? m : m.endsWith("'") ? m[0]! : `${m}'`, 190);
      this.trying = "";
      this.moving = false;
      if (key !== this.here(j.now, j.at)) return;
    }
    this.out = [...this.out, id];
    [this.note, this.good] = [look.no(id), false];
  }
  /** What to look at, first. Asked again, which one it is. */
  ask(look: Look): void {
    const { j } = this.a;
    const key = this.here(j.now, j.at);
    if (this.where !== key) [this.where, this.out, this.help] = [key, [], 0];
    this.note = "";
    if (this.help++) void this.pick(look, look.right);
  }
}
