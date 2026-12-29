import { defineComponent, type BeatVerb } from "@explore/protocol";
import { z } from "zod";
import { listIds } from "../chart/graph.ts";
import { Id, Tone } from "../chart/schema.ts";

const SHOW: readonly BeatVerb[] = ["appear", "highlight"];
export const MAX_RECIPIENTS = 5;
export const MAX_ROUNDS = 10;

const Words = (max: number) => z.string().min(1).max(max);

const Recipient = z.object({
  id: Id.describe("Names the recipient, for live fields (recipients.<id>.share) and properties, e.g. 'poor'"),
  label: Words(24).describe("Its name under its column, a few words, e.g. 'Low-income households'. Wraps to two lines"),
  share: z
    .number()
    .min(0)
    .default(1)
    .describe(
      'Its slice of the pool, as a weight (shares are divided by their sum: 70 and 30, or 0.7 and 0.3). A plain number or a bare value ({"=": "p"}) lets the learner drag the split on the pool bar; with two recipients and no rounds they can also pull either column up or down to move money between them. With two recipients use one value, p and {"=": "100-p"}',
    ),
  spend: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe("The fraction of each new amount it passes on in the next round, 0–1, overriding the top-level spend, e.g. 0.9 for people who spend nearly all of it, 0.3 for people who save most"),
  earns: z
    .number()
    .min(0)
    .default(1)
    .describe("Its slice of each round's spending, as a weight: who the passed-on money goes to next. Equal by default"),
  tone: Tone.default("ink"),
});

const State = z
  .object({
    pool: z.number().min(0).default(100).describe('The amount to hand out, e.g. 100. Live ({"=": "budget"}) to resize it'),
    label: Words(24).default("Pool").describe("The pool's name, e.g. 'Stimulus', 'Budget', 'Water'"),
    recipients: z
      .array(Recipient)
      .min(2)
      .max(MAX_RECIPIENTS)
      .describe("Who gets a share, 2–5, as columns from left to right. Every column is drawn to one scale: a full column is the whole pool"),
    at: z
      .number()
      .optional()
      .describe(
        'The playhead, in hops: 0 = all still in the pool, 1 = handed out, 1 + k = after k spending rounds; 2.5 is halfway through round 2. Make it a played value with a fine step ({"=": "t"}, step 0.01, max 1 + rounds) and dots carry the money across. Omit to show the end',
      ),
    rounds: z
      .number()
      .int()
      .min(0)
      .max(MAX_ROUNDS)
      .default(0)
      .describe("Spending rounds after the hand-out, 0–10. Each round every recipient passes on 'spend' of what it just got, through the hub, and keeps the rest: the multiplier. 0 = just share out the pool"),
    spend: z
      .number()
      .min(0)
      .max(1)
      .default(0.8)
      .describe('The fraction of each new amount passed on per round, 0–1 (the marginal propensity to consume; 1 − reserve ratio for bank lending). Live ({"=": "mpc"}) to compare'),
    via: Words(20).default("Spending").describe("The hub's name, where each round's money passes, e.g. 'Shops', 'Loans', 'Market'"),
    kept: Words(16).default("kept").describe("The word for what each keeps, in the key, e.g. 'saved', 'reserves'"),
    format: z.string().max(16).default("0").describe("How amounts read: '0' whole numbers, '$0', '0.0 L', '0%'"),
  })
  .superRefine((s, ctx) => {
    const ids = s.recipients.map((r) => r.id);
    for (const d of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) ctx.addIssue({ code: "custom", path: ["recipients"], message: `Two recipients are called "${d}"; give each its own id (now ${listIds(ids)})` });
  });

export type DistributionState = z.output<typeof State>;

export const distribution = defineComponent({
  type: "distribution",
  title: "Distribution",
  goodFor: [
    "handing out a fixed amount among a few recipients by share, with the learner choosing the split",
    "moving money between two people and seeing how much each gets: the learner drags the columns",
    "money spent on and re-spent in rounds: the spending multiplier, bank lending, anything that leaks a part each pass",
    "where a budget, a stimulus, water or votes end up",
  ],
  aliases: ["multiplier", "stimulus", "allocation", "allocate", "budget", "share", "split", "redistribution", "spending", "fiscal", "savings", "reserve", "lending", "pool"],
  state: State,
  display: z.object({}),
  size: { cols: 4, rows: 3 },
  minWidth: 260,
  properties: {
    at: { type: "number", description: "The playhead, in hops" },
    round: { type: "number", description: "Spending rounds finished" },
    left: { type: "number", description: "Pool not yet handed out" },
    total: { type: "number", description: "Everything received so far: the hand-out plus every round's spending" },
    spent: { type: "number", description: "Money that has passed through the hub so far" },
    multiplier: { type: "number", description: "total ÷ pool so far" },
    end: { type: "number", description: "Total received once every round has run" },
    limit: { type: "number", description: "Total if rounds went on for ever: pool + spend·a ÷ (1 − spend·earns); with one spend rate, pool ÷ (1 − spend)" },
    "recipients.*.share": { type: "number", description: "Its fraction of the pool, 0–1" },
    "recipients.*.holds": { type: "number", description: "What it holds now (kept + still to spend)" },
    "recipients.*.received": { type: "number", description: "Everything it has received so far" },
  },
  inputs: {
    at: { type: "number", description: "The playhead, in hops" },
    pool: { type: "number", description: "The amount to hand out" },
    spend: { type: "number", description: "Fraction passed on each round" },
    "recipients.*.share": { type: "number", description: "A recipient's weight in the split" },
    "recipients.*.spend": { type: "number", description: "A recipient's own spend fraction" },
  },
  beats: {
    describe: "'pool' (the bar), 'hub', and each recipient's column by id: appear, highlight",
    parts: (s) => {
      const st = s as { recipients?: { id: string }[] };
      return Object.fromEntries([["pool", SHOW], ["hub", SHOW], ...(st.recipients ?? []).map((r) => [r.id, SHOW])]);
    },
  },
  model: {
    models: "A fixed pool split by share, then rounds in which each recipient passes on a fixed fraction of what it last received, divided among the recipients by fixed weights, and keeps the rest. The total is conserved: pool = held + in transit + not yet handed out.",
    assumes: [
      "Each round's fraction passed on and who it goes to stay the same every round.",
      "Rounds happen one after another; the money moves in steps, not continuously.",
      "Nothing comes in from outside and nothing is lost except what is kept.",
    ],
    cannotShow: ["Prices, taxes, imports or interest changing the fractions as money moves.", "Time lags that differ between recipients."],
  },
  example: {
    label: "Stimulus",
    pool: 100,
    format: "$0",
    recipients: [
      { id: "low", label: "Low-income", share: 50, spend: 0.9 },
      { id: "high", label: "High-income", share: 50, spend: 0.4 },
    ],
    rounds: 4,
    via: "Shops",
    kept: "saved",
    at: 2.75,
  },
});
