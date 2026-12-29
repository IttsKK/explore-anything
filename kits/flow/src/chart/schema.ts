import { isIcon, unknownIcon } from "@explore/kit-core";
import { z } from "zod";

/** The most nodes a chart draws: enough for a small system, few enough to read at 420px. */
export const MAX_NODES = 14;
export const MAX_EDGES = 24;
export const MAX_TOKENS = 6;
export const MAX_STREAM = 8;

export const TONES = ["ink", "accent", "accent-2", "muted", "ok", "warn", "hot", "warm", "cool", "cold"] as const;
export const SHAPES = ["box", "pill", "diamond", "circle", "store"] as const;
export const EDGE_STYLES = ["arrow", "both", "line", "dashed"] as const;
export const TOKEN_SHAPES = ["dot", "packet", "tag"] as const;

export const Id = z
  .string()
  .regex(/^[A-Za-z][\w-]*$/, "Use a short name of letters, digits, - or _, starting with a letter, like browser, dns or r1")
  .max(24);
export const Tone = z.enum(TONES).describe("ink: the main thing; accent: live, chosen or newest; accent-2: the other kind beside accent (replies against requests, a second kind of part); muted: context; ok: right or reached; warn: wrong or a problem; hot, warm, cool, cold: temperature");
const Words = z.string().min(1).max(24);

export const Node = z.object({
  id: Id.describe("Names the node, for edges, routes and live fields, e.g. 'dns'"),
  label: Words.describe("The name inside the box, a few words (24 characters at most), e.g. 'DNS resolver'. Long names wrap to two lines"),
  icon: z
    .string()
    .refine(isIcon, { error: (iss) => unknownIcon(String(iss.input)) })
    .optional()
    .describe('A picture of the part above its name, e.g. "water-heater", "radiator", "fan". Find names with list_kits({ icons: "boiler" })'),
  sub: z.string().min(1).max(28).optional().describe("A few smaller words under the label, e.g. 'your laptop'. Hidden first when space is tight"),
  shape: z
    .enum(SHAPES)
    .default("box")
    .describe("'box' a step or a system; 'pill' a start, an end or a state; 'diamond' a decision; 'circle' a router, a commit or a state; 'store' a database or a tank"),
  tone: Tone.default("ink"),
  lit: z
    .number()
    .default(0)
    .describe('Glows when 1 (0.5 or more), e.g. the current state of a state machine: {"=": "s == 2"}. A token arriving lights its node by itself'),
  up: z
    .number()
    .default(1)
    .describe('0 takes the node down: dashed, and least-cost routes go round it. Make it a bare lesson value ({"=": "r3"}) and the learner can click the node to switch it'),
  value: z.number().optional().describe('A live number shown in the box, e.g. a temperature: {"=": "temp"}'),
  format: z.string().max(16).optional().describe("How value reads, e.g. '0°C', '$0.00'. Digits after the point set the decimals"),
});

export const Edge = z.object({
  from: Id.describe("The node it starts at"),
  to: Id.describe("The node it points to"),
  id: Id.optional().describe("Names the edge for live fields and goals; defaults to '<from>-<to>', e.g. 'browser-dns'"),
  label: z.string().min(1).max(24).optional().describe("A few words on the arrow, e.g. 'asks'. Leave it out when tokens carry the words"),
  style: z
    .enum(EDGE_STYLES)
    .default("arrow")
    .describe("'arrow' one way; 'both' a two-way link with two heads; 'line' a plain link (cables between routers), two-way; 'dashed' a guide or optional path, two-way. For there-and-back traffic, either one 'both' edge or two arrows (a → b and b → a), drawn side by side"),
  tone: Tone.default("muted"),
  lit: z.number().default(0).describe('Highlights it when 1, e.g. the branch a decision took: {"=": "x > 5"}'),
  up: z
    .number()
    .default(1)
    .describe('0 cuts it: a gap in warn, and least-cost routes avoid it. Make it a bare lesson value ({"=": "c1"}) and the learner can click it to cut and mend it'),
  heat: z
    .number()
    .optional()
    .describe('Colours the link by temperature: 0 cold (blue) to 1 hot (red). Live to follow a value: {"=": "(t - 20) / 60"} puts 20–80 °C on the scale'),
  cost: z
    .number()
    .min(0)
    .default(1)
    .describe('What it costs a least-cost route (from/to tokens) to use it, e.g. a link\'s delay. May be live: {"=": "w"}. Shown on the edge when display.costs is on'),
});

export const Token = z.object({
  id: Id.describe("Names the token, for live fields and goals, e.g. 'req'"),
  route: z
    .array(Id)
    .min(2)
    .max(24)
    .optional()
    .describe("The nodes it visits, in order; each pair needs an edge (either way). Repeat a node to go there and back: ['browser', 'dns', 'browser', 'server', 'browser']. End where you started for a cycle"),
  from: Id.optional().describe("Instead of route: where it starts. With 'to', it takes the cheapest path over working links, worked out again live when a link is cut or a cost changes"),
  to: Id.optional().describe("Instead of route: where it's going (with 'from')"),
  at: z
    .number()
    .default(0)
    .describe(
      'Hops travelled: 0 at the start, 1 at the second node, 2.5 halfway along the third hop. Make it live with a played lesson value that has a fine step (0.01; a step of 1 makes it jump node to node): {"=": "t"}. As a bare value name the learner can drag the token. Negative hides it (not sent yet), a repeating stream too: {"=": "on ? t : -1"} holds a flow back until a value turns it on',
    ),
  label: z.string().min(1).max(24).optional().describe("Words it carries the whole way, e.g. 'packet'"),
  labels: z
    .array(z.string().min(1).max(24))
    .min(1)
    .max(24)
    .optional()
    .describe("Words that change on the way, one per hop: labels[0] on the first hop, labels[1] from the second node on, … e.g. ['Where is example.com?', '93.184.216.34', 'GET /', 'the page']. One extra at the end is what it says once it arrives, e.g. ['example.com?', '?']"),
  shape: z
    .enum(TOKEN_SHAPES)
    .default("packet")
    .describe("'packet' a small capsule that points where it's going (messages, data); 'dot' a plain dot (heat, water, money); 'tag' a flag beside the node it's at (a git branch name, 'you are here')"),
  tone: Tone.default("accent"),
  count: z.number().int().min(1).max(MAX_STREAM).default(1).describe("A stream: this many tokens, 'gap' hops apart, e.g. 3 packets, or 6 drops round a cycle"),
  gap: z
    .number()
    .min(0.1)
    .max(8)
    .optional()
    .describe("Hops between tokens in a stream. Defaults to evenly spaced round a cycle, else 1"),
  repeat: z
    .boolean()
    .default(false)
    .describe("Keep going: on a cycle (route ends where it starts) tokens circulate; on an open route a new one leaves every 'gap' hops. Drive 'at' with a looping played value"),
  trail: z.boolean().default(true).describe("Edges it has travelled stay lit, the newest hop strongest; on a repeating route, the whole route is lit"),
});

export const Display = z.object({
  labels: z.boolean().default(true).describe("Edge labels and sub-labels; turn off for a bare picture"),
  costs: z.boolean().default(false).describe("Shows each edge's cost on it, for least-cost routing lessons"),
});

export type ToneName = (typeof TONES)[number];
export type Shape = (typeof SHAPES)[number];
export type EdgeStyle = (typeof EDGE_STYLES)[number];
export type TokenShape = (typeof TOKEN_SHAPES)[number];
