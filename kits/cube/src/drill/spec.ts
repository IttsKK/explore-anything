import { defineComponent } from "@explore/protocol";
import { z } from "zod";
import { parseMoves } from "../model/cube.ts";
import { F2L, SHAPES, TOPICS } from "../model/drill.ts";

const list = (o: object) => Object.keys(o).join(", ");
const State = z.object({
  topic: z.enum(TOPICS).default("f2l").describe("What to practise. f2l: a corner and its edge, all 41 cases. cross: a white cross a few turns away, further each time. yellowCross: the last layer's first look. Or one technique"),
  ask: z.enum(["do", "name", "spot"]).default("do").describe("do: solve the case. name: say which case it is (f2l, yellowCross). spot: a corner lights up on a mixed cube, tap the edge that goes with it (f2l)"),
  cases: z.array(z.string()).max(8).default([]).describe(`Only these sorts, easiest first. f2l: ${list(F2L)}. yellowCross: ${list(SHAPES)}. Empty: all of them. For name, the first four are the choices, so give two to four`),
  rounds: z.number().int().min(1).max(20).default(6).describe("How many goes"),
  help: z.enum(["fade", "none", "turns"]).default("fade").describe("For ask do. fade: the first is done together, the second starts with a hint, the rest are theirs. none: theirs from the start. turns: always shows the turns"),
  on: z.enum(["screen", "mine"]).default("screen").describe("screen: they turn the cube here. mine: a real one in their hands, each case a few turns from the last and no scan. It has to be solved to begin with; for f2l and yellowCross the first two layers are enough, for cross the white cross"),
  moves: z.string().max(200).optional().describe('A technique of your own instead of topic: its turns from the case to a solved cube, "R U R\' U\'"'),
  name: z.string().max(40).optional().describe("What your own technique is called"),
  why: z.string().max(200).optional().describe("One line on what your own technique does, shown as its hint"),
  seed: z.number().int().default(1).describe("Another number asks other cases"),
  results: z.array(z.object({ id: z.string().describe("Which case"), name: z.string().describe("Its name"), how: z.enum(["together", "own", "hint", "shown", "missed"]).describe("How they did it"), secs: z.number().describe("Seconds it took") })).max(20).default([]).describe("Filled in by the window: how each go went"),
  redo: z.array(z.string()).max(20).default([]).describe("Filled in by the window: the ones they chose to do again"),
}).superRefine((s, c) => {
  const no = (path: string, message: string) => c.addIssue({ code: "custom", path: [path], message });
  if (s.moves !== undefined) try { if (!parseMoves(s.moves).length) no("moves", "Give the technique's turns"); } catch (e) { no("moves", (e as Error).message); }
  const sorts: Record<string, object> = { f2l: F2L, yellowCross: SHAPES };
  const known = s.moves ? undefined : sorts[s.topic];
  if (s.cases.length && !known) no("cases", `${s.moves ? "Your own technique" : s.topic} has only one case: leave cases out`);
  for (const x of s.cases) if (known && !(x in known)) no("cases", `There's no "${x}" in ${s.topic}. Use ${list(known)}`);
  if (s.ask === "name" && !known) no("ask", "Only f2l and yellowCross have cases to name");
  if (s.ask === "name" && s.cases.length === 1) no("cases", "Naming needs at least two sorts to tell apart");
  if (s.ask === "spot" && (s.topic !== "f2l" || s.moves)) no("ask", "spot goes with topic f2l");
});
export type DrillState = z.infer<typeof State>;

export const drill = defineComponent({
  type: "drill",
  title: "Rubik's Cube practice",
  goodFor: ["practising one cube technique, stage or F2L case over and over, with less help each time", "learning to spot F2L pairs or tell cases apart", "drilling on a real cube with only a few turns between goes"],
  subject: ["Rubik", "Rubix", "F2L", "speedcubing", "speedcube", "CFOP"],
  aliases: ["practice", "practise", "drill", "f2l cases", "recognition", "lookahead", "algorithm trainer", "cubing"],
  state: State,
  display: z.object({}),
  size: { cols: 4, rows: 4 },
  minWidth: 300,
  fills: true,
  aspect: 1,
  properties: {
    round: { type: "number", description: "Goes finished" },
    own: { type: "number", description: "Goes done without help, or right first time" },
    helped: { type: "number", description: "Goes that needed a hint, the turns, or were missed. The one done together isn't counted" },
    done: { type: "number", description: "1 when every go is finished" },
  },
  inputs: {},
  model: {
    models: "A standard 3×3 cube. Every case is set up and checked by turning it, and any way of solving one counts.",
    assumes: ["Held yellow up, green in front, the pair's gap at the front right."],
    cannotShow: ["What a real cube looks like after a go: for those it takes the learner's word."],
  },
  example: { topic: "f2l", cases: ["ready", "clash"], rounds: 5, help: "none" },
});
