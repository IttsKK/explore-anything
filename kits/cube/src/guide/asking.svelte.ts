import { applyMoves, COLOUR, holdFor, SOLVED, type Cube, type Face } from "../model/cube.ts";
import type { Evidence } from "../scan/evidence.ts";
import type { Stage } from "../stage/stage.ts";

/** Which sticker of a cube held white up, green in front lands at each place when it's held another way. */
const placed = (top: Face, front: Face): number[] => [...applyMoves(Array.from({ length: 54 }, (_, i) => String.fromCharCode(256 + i)).join(""), holdFor(SOLVED, top, front))].map((c) => c.charCodeAt(0) - 256);

/**
 * Settles squares the camera couldn't, one question at a time. What it saw of the rest is kept, so
 * each answer is worked back through the whole cube and usually settles others too.
 */
export class Asking {
  evidence = $state.raw<Evidence | undefined>();
  /** The square asked about, by its place on the cube as it's held. */
  at = $state<number | undefined>();
  likely = $state.raw<Face[]>([]);
  /** They're looking for a wrong one themselves. */
  looking = $state(false);
  /** Squares still to ask, this one with them. */
  left = $state(0);
  /** What came of the last answer. */
  note = $state("");
  hold: { top: Face; front: Face } = { top: "U", front: "F" };
  private from: number[] = [];

  /** The cube as it stands, the way it's held. */
  get cube(): Cube { return this.from.map((i) => this.evidence!.cube[i]!).join(""); }
  /** Which side the square is on, of up, right, front, down, left, back. */
  private get on(): number { return Math.floor((this.at ?? 18) / 9); }
  private middle(side: number): string { return COLOUR[this.cube[side * 9 + 4] as Face]; }
  get side(): string { return this.middle(this.on); }
  /** How to hold theirs to see the same as the picture: with the square's side facing them. */
  get how(): string {
    const on = this.on;
    const level = on !== 0 && on !== 3;
    return `Hold yours with ${this.middle(0)} on top and ${this.middle(level ? on : 2)} facing you${level ? "" : on ? ", then look underneath" : ", then look at the top"}.`;
  }

  /** Which of the side's nine it is, as they see it held like that. */
  get where(): string {
    const [row, col] = [Math.floor(this.at! % 9 / 3), this.at! % 3];
    return [["top left", "top middle", "top right"], ["middle left", "middle", "middle right"], ["bottom left", "bottom middle", "bottom right"]][row]![col]!;
  }

  /** What to draw: squares still in question are blank, not a guess. */
  private draw(stage: Stage | undefined, pop: boolean): void {
    const open = new Set(this.looking ? [] : this.evidence!.doubt.map((i) => this.from.indexOf(i)));
    if (this.at !== undefined) open.add(this.at);
    const shown = [...this.cube].map((c, i) => (open.has(i) ? "?" : c)).join("");
    if (stage && stage.shown !== shown) stage.set(shown, pop);
  }
  start(stage: Stage | undefined, evidence: Evidence, hold: { top: Face; front: Face }, looking: boolean): void {
    [this.evidence, this.hold, this.looking, this.note] = [evidence, hold, looking, ""];
    this.from = placed(hold.top, hold.front);
    this.at = undefined;
    this.answered = 0;
    if (!looking) this.next(stage); else { this.pick(stage, undefined); }
  }
  /** Asks about the next one. False when there's nothing left to ask. */
  private next(stage: Stage | undefined): boolean {
    const { doubt } = this.evidence!;
    this.left = doubt.length;
    this.pick(stage, doubt.length ? this.from.indexOf(doubt[0]!) : undefined);
    return doubt.length > 0;
  }
  pick(stage: Stage | undefined, at: number | undefined): void {
    if (at !== undefined && at % 9 === 4) return;
    this.at = at;
    this.draw(stage, true);
    if (at === undefined) { stage?.ask([]); stage?.find([]); } else stage?.wonder(at);
    if (at === undefined) { if (this.looking) stage?.face("home"); return; }
    const now = this.cube[at] as Face;
    // One they say is wrong isn't what it was read as.
    this.likely = this.evidence!.likely(this.from[at]!).filter((f) => !this.looking || f !== now);
  }
  /** Back a step: to looking, or to the question before. False when there's nothing before this. */
  back(stage: Stage | undefined): boolean {
    this.note = "";
    if (this.looking && this.at !== undefined) { this.pick(stage, undefined); return true; }
    if (!this.answered) return false;
    this.answered--;
    this.evidence!.undo();
    if (this.looking) this.pick(stage, undefined); else this.next(stage);
    return true;
  }
  /** Answers given since this began. */
  private answered = 0;
  /** Their answer. True when that was the last thing to ask. */
  tell(stage: Stage | undefined, f: Face): boolean {
    if (this.at === undefined) return false;
    const [before, at] = [this.cube, this.at];
    if (!this.evidence!.tell(this.from[at]!, f)) { this.note = `No real cube has ${COLOUR[f]} there with everything else you've said. Have another look.`; return false; }
    this.answered++;
    const others = [...this.cube].filter((c, i) => c !== before[i] && i !== at).length;
    this.note = others ? `Got it. That ${this.looking ? "changed" : "settled"} ${others === 1 ? "another square" : `${others} others`} too.` : "Got it.";
    if (this.looking) { this.pick(stage, undefined); return false; }
    return !this.next(stage);
  }
}
