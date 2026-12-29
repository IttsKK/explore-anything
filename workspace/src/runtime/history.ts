import type { Item } from "@explore/protocol";

const LIMIT = 50;

/** The learner-changeable part of a step: its values and its components. */
export interface Snapshot {
  current: Record<string, number>;
  items: Item[];
}

/**
 * Undo for the learner's own changes within a step. Each settled gesture is
 * one step back. A new step (or the AI's changes) starts a fresh history.
 */
export class History {
  private stack: Snapshot[] = [];
  private pending: Snapshot | undefined;

  /** Call before the first change of a gesture. */
  begin(snapshot: Snapshot): void {
    this.pending ??= snapshot;
  }

  /** Call when the gesture settles. */
  settle(snapshot: Snapshot): void {
    this.stack.push(this.pending ?? snapshot);
    if (this.stack.length > LIMIT) this.stack.shift();
    this.pending = undefined;
  }

  undo(): Snapshot | undefined {
    this.pending = undefined;
    return this.stack.pop();
  }

  clear(): void {
    this.stack = [];
    this.pending = undefined;
  }

  get canUndo(): boolean {
    return this.stack.length > 0;
  }
}
