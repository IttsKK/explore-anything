import { SPOTS, type Cube } from "./cube.ts";
import { bottomCorners, bottomEdges, middleEdges, settled } from "./task.ts";

/** How far a stage has got: its pieces home, out of four. Nothing for a stage that isn't done piece by piece. */
export function tally(cube: Cube, stage: string): { done: number; of: number } | undefined {
  const home = (list: number[][]) => list.map((at) => settled(cube, at));
  if (stage === "White cross") return { done: home(bottomEdges).filter(Boolean).length, of: 4 };
  if (stage === "White corners") return { done: home(bottomCorners).filter(Boolean).length, of: 4 };
  if (stage === "Middle layer") return { done: home(middleEdges).filter(Boolean).length, of: 4 };
  if (stage === "First two layers") {
    const beside = (corner: number[]) => middleEdges.find((e) => { const [x, , z] = SPOTS[corner[0]!]!.at; const at = SPOTS[e[0]!]!.at; return at[0] === x && at[2] === z; })!;
    return { done: bottomCorners.filter((c) => settled(cube, c) && settled(cube, beside(c))).length, of: 4 };
  }
  return undefined;
}

const COUNT = ["None", "One", "Two", "Three", "All four"];
const THINGS: Record<string, string> = { "White cross": "white edges", "White corners": "white corners", "Middle layer": "middle edges", "First two layers": "pairs" };
/** Said when a stage starts part done, so nobody thinks it was skipped. */
export function already(cube: Cube, stage: string): string {
  const t = tally(cube, stage);
  return t && t.done && t.done < t.of ? `${COUNT[t.done]} of your four ${THINGS[stage]} ${t.done === 1 ? "is" : "are"} in place already, so there ${t.of - t.done === 1 ? "is one" : `are ${["", "one", "two", "three"][t.of - t.done]}`} to do.` : "";
}
