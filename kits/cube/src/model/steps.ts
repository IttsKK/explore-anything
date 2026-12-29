import { name, type Task } from "./task.ts";

/** How a stage is done, in the few steps that work for every piece of it. */
export interface Steps { title: string; steps: string[]; /** Something to look out for. */ mind?: string }

/** With yellow up, each side's right-hand neighbour: green, orange, blue, red. */
const ROUND = ["F", "L", "B", "R"];
/** Two colours that meet, the one held in front first. */
export const held = (two: string[]): string[] => (two.length === 2 && ROUND[(ROUND.indexOf(two[0]!) + 1) % 4] !== two[1] ? [two[1]!, two[0]!] : two);
const holdGap = (c: string[]) => `Hold ${name(held(c)[0]!)} in front and ${name(held(c)[1]!)} on the right.`;
const HOW: Record<string, (mine: string[], blind: boolean) => Steps> = {
  "White cross": ([c]) => ({
    title: "Every edge, the same three steps",
    steps: [
      `Bring ${c ? "it" : "a white edge"} to the top, white facing up.`,
      `Turn the top until ${c ? `${name(c)} meets the ${name(c)} middle` : "its other colour meets its middle"}.`,
      "Turn that side twice. It lands underneath.",
    ],
    mind: "If step 1 moves an edge you've finished, put it back before step 2.",
  }),
  "White corners": (c) => ({
    title: "Every corner, the same three steps",
    steps: [
      c.length ? holdGap(c) : "Pick a white corner on top. Hold its two middles in front and on the right.",
      `Turn the top until ${c.length ? "it's" : "the corner's"} above the gap.`,
      "Repeat these four turns until white is down.",
    ],
    mind: "In the bottom, but wrong? Held front right, the four turns bring it up.",
  }),
  "Middle layer": (c, blind) => ({
    title: "Every edge, the same three steps",
    steps: [
      `${c.length ? "" : "Find an edge on top with no yellow. "}Turn the top until its side matches the middle below.`,
      "Hold that side facing you. Is its top colour's middle on your right or left?",
      blind ? "Right: U R U′ R′ U′ F′ U F. Left: U′ L′ U L U F U′ F′." : "Do the turns for that way.",
    ],
    mind: "In the middle, but wrong? Held front right, the turns for the right bring it up.",
  }),
  "First two layers": (c) => ({
    title: "Every pair, the same three steps",
    steps: [
      c.length ? holdGap(c) : "Pick a white corner and the edge with its other two colours. Hold their gap at the front right.",
      "Get the corner and its edge on top, ready to go in.",
      "Open the gap, turn the top, close it.",
    ],
    mind: "Ready is one of two: touching with colours matching, or the corner above the gap with its edge across the top.",
  }),
  "Yellow cross": () => ({
    title: "Three steps, until there's a cross",
    steps: ["Look at the four top edges: a yellow line, an L, or neither.", "Hold a line left to right, or an L at the back and left.", "Do these six turns, then look again."],
  }),
  "Match the edges": () => ({
    title: "Three steps, once or twice",
    steps: ["Turn the top until two edges next to each other match their middles.", "Hold those two at the back and the right.", "Do these turns. Then line up the top."],
    mind: "Only opposite ones match? Do the turns once and look again.",
  }),
  "Place the corners": () => ({
    title: "Three steps, once or twice",
    steps: ["Find a corner already between its three colours. Twisted is fine.", "Hold it at the front right.", "Do these turns, and again if the others aren't placed."],
    mind: "None in place? Do the turns from any side and look again.",
  }),
  "Turn the corners": () => ({
    title: "Three steps, corner by corner",
    steps: ["Hold a corner that isn't yellow on top at the front right.", "Repeat these four turns until it is.", "Turn only the top to bring the next one there."],
    mind: "It looks broken until the last corner. Keep going.",
  }),
};

/** The steps for a stage, about this very piece when there is one. `blind`: how their cube looks now isn't known. */
export const stepsFor = (stage: string, task?: Task, blind = false): Steps | undefined => HOW[stage]?.((task?.find[0] ?? []).filter((c) => c !== "U"), blind);
