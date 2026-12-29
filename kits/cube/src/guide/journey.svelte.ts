import { applyMove, applyMoves, inverseMove, isSolved, type Cube } from "../model/cube.ts";
import type { Part } from "../model/task.ts";
import { planFor } from "./goal.ts";
import type { GuideState } from "./spec.ts";

/** The plan from a cube, and where along it the learner is. */
export class Journey {
  cube = $state<Cube>("");
  at = $state(0);
  parts = $state.raw<Part[]>([]);
  planning = $state(false);
  /** Turns made off the plan, so Back can take them back. */
  private past: { cube: Cube; at: number; move: string }[] = $state.raw([]);
  private ask = 0;
  private key = "";

  readonly turns = $derived(this.parts.flatMap((p) => p.moves));
  readonly now = $derived(this.cube ? applyMoves(this.cube, this.turns.slice(0, this.at)) : "");
  /** The part under way, and how many of its turns are made. */
  readonly spot = $derived.by(() => {
    let n = this.at;
    for (let i = 0; i < this.parts.length; i++) {
      const size = this.parts[i]!.moves.length;
      if (n < size) return { part: i, made: n };
      n -= size;
    }
    return { part: this.parts.length, made: 0 };
  });
  /** Turns to go before this part ends. */
  readonly leftInPart = $derived((this.parts[this.spot.part]?.moves.length ?? 0) - this.spot.made);
  readonly next = $derived(this.turns[this.at]);
  readonly done = $derived(!this.planning && this.parts.length > 0 && this.at >= this.turns.length);
  readonly solved = $derived(this.now ? isSolved(this.now) : false);
  readonly canBack = $derived(this.at > 0 || this.past.length > 0);

  /** Follows the state: a new cube or goal makes a new plan. */
  async follow(s: GuideState, cube: Cube, at: number): Promise<void> {
    const key = JSON.stringify([cube, s.goal, s.pattern, s.technique, s.moves, s.name, s.parts, s.from, s.top, s.front, s.method]);
    if (key === this.key) { this.at = Math.min(at, this.turns.length); return; }
    this.key = key;
    const ask = ++this.ask;
    this.cube = cube;
    this.at = 0;
    this.parts = [];
    if (!cube) return;
    this.planning = true;
    const parts = await planFor(s, cube);
    if (ask !== this.ask) return;
    this.parts = parts;
    this.at = Math.min(at, this.turns.length);
    this.planning = false;
  }

  /** The turn that undoes the last one, and where that leaves things. */
  back(): { move: string; cube: Cube; at: number } | undefined {
    if (this.at > 0) return { move: inverseMove(this.turns[this.at - 1]!), cube: this.cube, at: this.at - 1 };
    const last = this.past.at(-1);
    if (!last) return undefined;
    this.past = this.past.slice(0, -1);
    return { move: inverseMove(last.move), cube: last.cube, at: last.at };
  }
  /** A turn that wasn't the next one: the plan starts again from there. */
  stray(move: string): { cube: Cube; at: number } {
    this.past = [...this.past.slice(-40), { cube: this.cube, at: this.at, move }];
    return { cube: applyMove(this.now, move), at: 0 };
  }
  forget(): void { this.past = []; }
}
