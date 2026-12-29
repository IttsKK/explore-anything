import { COLOUR, isSolved, type Cube, type Face } from "../model/cube.ts";
import { already, tally } from "../model/legs.ts";
import type { Part } from "../model/task.ts";
import type { GuideState } from "./spec.ts";

interface Now {
  goal: GuideState["goal"];
  why: string | undefined;
  /** The cube to pick up and hold the same way, before the first turn. */
  holding: Cube | undefined;
  /** They've been turning it on their own, so it may not match any more. */
  again: boolean;
  done: boolean;
  solved: boolean;
  part: Part | undefined;
  /** They did some of it their own way, so whether it came out is for them to say. */
  own: boolean;
  /** Pieces they did without being given the turns. */
  alone?: number;
  /** Their cube is part solved: what that means for the lesson. */
  ahead?: string;
  /** What the next turn does, when the first piece is being done together. */
  turn?: string | undefined;
}

/** What to say beside the cube right now. */
export function tell({ goal, why, holding, again, done, solved, part, own, turn, alone = 0, ahead = "" }: Now): { title: string; why: string } {
  if (holding) {
    const [top, front] = [COLOUR[holding[4] as Face], COLOUR[holding[22] as Face]];
    return { title: "Hold it like this", why: `${top[0]!.toUpperCase()}${top.slice(1)} on top, ${front} facing you. ${again ? "If yours looks different by now, scan it again first." : "Keep it that way: every turn is said from where you're sitting."}${ahead && !again ? ` ${ahead}` : ""}` };
  }
  const yours = alone > 1 ? ` You worked out ${alone} pieces yourself. Mix it up and try to beat that.` : "";
  if (done) {
    if (own) return { title: "That's every stage", why: "If every side of yours is one colour, you've solved it. If not, scan it and carry on from where it is." + yours };
    if (solved) return { title: "Solved", why: goal === "learn" ? `Every stage you just used is the same next time: only the pieces' places change.${yours}` : goal === "technique" ? "Your cube finished on the move you came to learn." : "Every side one colour." };
    if (goal === "pattern") return { title: "There it is", why: "Turn it all the way round: every side has it." };
    return { title: "That's all of it", why: why ?? "Go back and run it again until your hands know it." };
  }
  if (part) return { title: part.title, why: turn ?? part.why };
  if (goal === "play") return { title: "Your cube", why: "Drag a side to turn it. Drag around it to look." };
  return solved ? { title: "Already solved", why: goal === "learn" || goal === "solve" ? "Turn it about 20 times, any way you like, then come back to it." : "" } : { title: "", why: "" };
}

/** Said when their cube is part solved, so a stage that's done isn't taken for one that was skipped. */
export function headStart(cube: Cube): string {
  const done = tally(cube, "White cross")!.done;
  if (done < 2 || isSolved(cube)) return "";
  return `${done === 4 ? "Your white cross is done already, so it isn't taught here." : already(cube, "White cross")} To learn every step from the start, turn it about 20 times and scan it again.`;
}
