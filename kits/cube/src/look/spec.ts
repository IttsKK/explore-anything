import { defineComponent } from "@explore/protocol";
import { z } from "zod";
import { parseMoves } from "../model/cube.ts";
import { pieceNamed } from "../model/drill.ts";

const moves = z.string().max(300).superRefine((text, c) => { try { parseMoves(text); } catch (e) { c.addIssue({ code: "custom", message: (e as Error).message }); } });
const piece = z.string().max(40).refine((t) => pieceNamed(t), { message: 'Name a piece by its colours, "white green orange" for a corner, "green orange" for an edge, "white" for a middle. Opposite colours never share a piece' });

const State = z.object({
  start: moves.default("").describe("Turns that set the cube up from solved, held yellow up, green in front, so orange is on the right"),
  beats: z.array(z.object({
    title: z.string().max(60).describe("What to notice"),
    say: z.string().max(240).default("").describe("Why, in a sentence or two"),
    light: z.array(piece).max(8).default([]).describe('Pieces to light up, by colour; the rest go quiet: ["white green orange", "green orange"]'),
    hide: z.boolean().default(false).describe("Turn every other square grey, for when only these pieces matter"),
    view: z.enum(["front", "right", "back", "left", "under"]).default("front").describe("The side brought to face them"),
    moves: moves.default("").describe("Turns made as this comes up, carrying on from the one before"),
  })).min(1).max(12).describe("The pictures, in order. Each is one idea"),
  at: z.number().int().min(0).default(0).describe("Filled in by the window: which one they're on"),
});
export type LookState = z.infer<typeof State>;

export const look = defineComponent({
  type: "look",
  title: "Rubik's Cube picture",
  goodFor: ["pointing out pieces of a cube, one idea at a time", "showing what a few turns do to chosen pieces"],
  subject: ["Rubik", "Rubix", "F2L", "speedcubing", "speedcube", "CFOP"],
  aliases: ["highlight piece", "cube diagram", "explain a case"],
  state: State,
  display: z.object({}),
  size: { cols: 4, rows: 4 },
  minWidth: 300,
  fills: true,
  aspect: 1,
  properties: { at: { type: "number", description: "Which picture they're on, from 1" }, done: { type: "number", description: "1 on the last one" } },
  inputs: {},
  model: { models: "A standard 3×3 cube, every turn exact.", assumes: ["Held yellow up, green in front, orange on the right."], cannotShow: [] },
  example: { start: "R U R' U'", beats: [{ title: "Two pieces, one gap", say: "The corner and its edge share green and orange.", light: ["white green orange", "green orange"] }] },
});
