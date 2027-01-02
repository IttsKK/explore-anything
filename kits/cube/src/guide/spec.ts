import { defineComponent } from "@explore/protocol";
import { z } from "zod";
import { parseMoves } from "../model/cube.ts";
import { stagesOf } from "../model/learn.ts";
import { PATTERNS, TECHNIQUES } from "../model/library.ts";

const ids = (o: object) => Object.keys(o) as [string, ...string[]];
const colour = z.enum(["white", "red", "green", "yellow", "orange", "blue"]);

const moves = z.string().max(600).superRefine((text, c) => {
  try { parseMoves(text); } catch (e) { c.addIssue({ code: "custom", message: (e as Error).message }); }
});

const State = z.object({
  goal: z.enum(["learn", "solve", "pattern", "technique", "moves", "play"]).default("learn").describe("learn: teaches the beginner method on their own cube, piece by piece, saying why. solve: fewest turns. pattern: makes a pattern. technique: sets their cube up so a technique finishes it, then does it. From a mixed cube the setting up alone is about 20 turns, so for a step of solving (an F2L pair, a last layer algorithm) use learn, where it comes up by itself. moves: plays your parts from the start as they are. play: a cube to turn, no plan"),
  method: z.enum(["layers", "pairs"]).default("layers").describe("For goal learn. layers: the beginner method. pairs: the beginner method with F2L, each white corner going in together with its edge, for someone who asks for F2L or already knows layers. It teaches F2L on the pairs of their own cube, so one guide does it: no separate example steps"),
  basics: z.boolean().default(true).describe("For goal learn: shows each stage first. Then, on their own cube, they look and pick what to do next from pictures, and get its turns one at a time. Keep it on for someone relearning. false only if they ask for no teaching"),
  know: z.array(z.enum([...new Set([...stagesOf("layers"), ...stagesOf("pairs")])] as [string, ...string[]])).max(7).default([]).describe("For goal learn: stages they already know, from the first on, [\"White cross\"]. They do those their own way before showing their cube, and the teaching starts at the next one"),
  start: z.string().max(600).default("mine").describe('mine: their own cube, held up to the camera (or a practice one, or colours tapped in): use it when they have a cube. scrambled: a practice cube. solved: a solved one, or for a technique from ready, one that needs only it. Or the moves that scramble it, "R U R\' U\'"'),
  pattern: z.enum(ids(PATTERNS)).optional().describe("For goal pattern. For one not listed, give moves (from a solved cube) and name"),
  technique: z.enum(ids(TECHNIQUES)).optional().describe("For goal technique. For one not listed, give parts and name"),
  moves: moves.optional().describe("For goal pattern: a pattern of your own, from a solved cube"),
  name: z.string().max(40).optional().describe("What your own pattern or technique is called"),
  why: z.string().max(200).optional().describe("One line on what your own technique does"),
  parts: z.array(z.object({
    title: z.string().max(44).describe("What this part does: Lift the corner out"),
    why: z.string().max(200).default("").describe("Why these turns, in a sentence or two"),
    moves: moves.describe('Its turns: "R U R\'"'),
  })).max(20).optional().describe("For goals technique and moves: the turns in small parts, each one idea"),
  from: z.enum(["ready", "solved"]).default("ready").describe("For goal technique. ready: the cube is set up so the technique solves it. solved: starts solved, to see exactly which pieces it moves"),
  top: colour.default("yellow").describe("For goal technique: the colour held on top"),
  front: colour.default("green").describe("For goal technique: the colour facing them"),
  cube: z.string().regex(/^([URFDLB]{54})?$/).default("").describe("Filled in by the window: the cube the plan starts from"),
  at: z.number().int().min(0).default(0).describe("Filled in by the window: turns made so far"),
  own: z.boolean().default(false).describe("Filled in by the window: they've done a piece their own way since the scan"),
  led: z.array(z.string().max(40)).max(20).default([]).describe("Filled in by the window: stages they've been shown here"),
  alone: z.number().int().min(0).max(99).default(0).describe("Filled in by the window: times they picked what to do next, first try and without help"),
  of: z.string().default("").describe("Filled in by the window: which plan cube and at belong to"),
}).superRefine((s, c) => {
  const need = (ok: unknown, path: string, message: string) => { if (!ok) c.addIssue({ code: "custom", path: [path], message }); };
  if (s.goal === "pattern") need(s.pattern || s.moves, "pattern", `Pick a pattern (${ids(PATTERNS).join(", ")}) or give moves`);
  if (s.goal === "technique") need(s.technique || s.parts?.length, "technique", `Pick a technique (${ids(TECHNIQUES).join(", ")}) or give parts`);
  if (s.goal === "moves") need(s.parts?.length, "parts", "Give the turns as parts: [{title, why, moves}]");
  const across: Record<string, string> = { white: "yellow", yellow: "white", red: "orange", orange: "red", green: "blue", blue: "green" };
  need(s.top !== s.front && across[s.top] !== s.front, "front", `${s.top} and ${s.front} can't be on top and in front together: they're ${s.top === s.front ? "the same" : "opposite sides"}`);
  if (s.start && !["mine", "scrambled", "solved"].includes(s.start)) try { parseMoves(s.start); } catch (e) { c.addIssue({ code: "custom", path: ["start"], message: `start is mine, scrambled, solved or scrambling moves. ${(e as Error).message}` }); }
});

export type GuideState = z.infer<typeof State>;

export const guide = defineComponent({
  type: "guide",
  title: "Rubik's Cube",
  goodFor: ["solving the learner's own Rubik's Cube, scanned with the camera", "learning the beginner method, a technique or an algorithm", "making a pattern on a cube"],
  subject: ["Rubik", "Rubix", "F2L", "speedcubing", "speedcube", "CFOP"],
  aliases: ["rubik", "rubiks", "rubik's cube", "3x3", "speedcube", "cubing", "algorithm", "scramble", "solve my cube", "checkerboard", "oll", "pll", "f2l", "first two layers", "t-perm", "sune"],
  state: State,
  display: z.object({}),
  size: { cols: 4, rows: 4 },
  minWidth: 300,
  fills: true,
  aspect: 1,
  properties: {
    ready: { type: "number", description: "1 once there's a cube to work on" },
    scanned: { type: "number", description: "1 when it's their own cube, from the camera or tapped in" },
    stage: { type: "number", description: "Beginner method stage under way: 1 to 7, or 1 to 6 with pairs" },
    turns: { type: "number", description: "Turns made in this plan" },
    left: { type: "number", description: "Turns still to go" },
    solved: { type: "number", description: "1 when every side is one colour" },
    done: { type: "number", description: "1 when the plan is finished" },
  },
  inputs: {},
  model: {
    models: "A standard 3×3 cube, every turn exact. Fewest turns is at most 22, found by a two-phase solver; it isn't always the shortest there is.",
    assumes: ["Standard colours: white opposite yellow, red opposite orange, green opposite blue."],
    cannotShow: ["Other sizes (2×2, 4×4), or cubes with other colours or pictures."],
  },
  example: { goal: "learn", start: "R U2 F' L D2 B R' U F2 L'" },
});
