import { defineComponent, type BeatVerb } from "@explore/protocol";

const SHOW: readonly BeatVerb[] = ["appear", "draw", "highlight"];
import { z } from "zod";
import { listIds } from "../chart/graph.ts";
import { Id, Tone } from "../chart/schema.ts";

export const MAX_ACTORS = 5;
export const MAX_MESSAGES = 12;
export const MAX_MARKS = 3;

const Actor = z.object({
  id: Id.describe("Names the actor, for messages, e.g. 'browser'"),
  label: z.string().min(1).max(24).describe("The name at the top of its column, e.g. 'Your browser'. Wraps to two lines when the column is narrow"),
  tone: Tone.default("ink"),
});

const Message = z.object({
  from: Id.describe("The actor that sends it"),
  to: Id.describe("The actor it goes to; the same as 'from' for work an actor does itself (a short loop), e.g. 'renders the page'"),
  label: z.string().min(1).max(24).describe("A few words on the arrow, e.g. 'SYN' or 'GET /'"),
  id: Id.optional().describe("Names the message, for live fields"),
  style: z.enum(["arrow", "reply"]).default("arrow").describe("'arrow' solid; 'reply' dashed, for an answer"),
  takes: z
    .number()
    .min(0)
    .default(1)
    .describe('How long it takes to arrive, in units: the arrow\'s downward slant. Make it live ({"=": "d"}) and every arrow tilts as d changes'),
  tone: Tone.default("ink").describe("The arrow's colour by meaning. 'accent-2' on the replies (with the answering actor in accent-2 too) tells requests and answers apart at a glance; the packet flies in it"),
});

const Mark = z.object({
  time: z.number().min(0).describe('A moment on the time axis, drawn as a dashed line across, e.g. a guess: {"=": "guess"}'),
  label: z.string().min(1).max(20).describe("Words on the line, e.g. 'Your guess' or 'Timeout'"),
  tone: Tone.default("accent"),
});

const State = z
  .object({
    actors: z.array(Actor).min(2).max(MAX_ACTORS).describe("Who talks, 2–5, as columns from left to right"),
    messages: z
      .array(Message)
      .min(1)
      .max(MAX_MESSAGES)
      .describe("What they send, 1–12, in order, one after another: each starts when the one before has arrived"),
    at: z
      .number()
      .default(0)
      .describe(
        'The playhead, in messages: 2.5 is halfway through the third. Delivered messages are drawn whole, the one in flight up to its packet, later ones not yet. Make it a played value ({"=": "t"}) to watch the exchange happen; a bare value lets the learner drag the playhead',
      ),
    unit: z.string().max(8).default("ms").describe("Words for the time, e.g. 'ms', 's' or 'days'; the clock reads '240 ms'"),
    marks: z.array(Mark).max(MAX_MARKS).default([]).describe("Dashed lines across at given times, e.g. the learner's guess or a timeout"),
  })
  .superRefine((s, ctx) => {
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    const ids = s.actors.map((a) => a.id);
    for (const d of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) issue(["actors"], `Two actors are called "${d}"; give each its own id`);
    const known = new Set(ids);
    s.messages.forEach((m, i) => {
      for (const k of ["from", "to"] as const) if (!known.has(m[k])) issue(["messages", i, k], `No actor "${m[k]}"; actors are ${listIds(ids)}`);
    });
    const mids = s.messages.flatMap((m) => (m.id ? [m.id] : []));
    for (const d of new Set(mids.filter((id, i) => mids.indexOf(id) !== i))) issue(["messages"], `Two messages are called "${d}"; give each its own id`);
  });

export type SequenceState = z.output<typeof State>;
export type SequenceMessage = SequenceState["messages"][number];

export const sequence = defineComponent({
  type: "sequence",
  title: "Sequence",
  goodFor: ["round trips and handshakes, where timing matters", "who sends what to whom, in order", "why a far-away server makes a page slow"],
  state: State,
  display: z.object({}),
  size: { cols: 4, rows: 3 },
  minWidth: 260,
  properties: {
    at: { type: "number", description: "Where the playhead is, in messages" },
    delivered: { type: "number", description: "How many messages have arrived" },
    elapsed: { type: "number", description: "The time up to the playhead, in units" },
    total: { type: "number", description: "How long the whole exchange takes, in units" },
  },
  inputs: {
    at: { type: "number", description: "The playhead, in messages" },
    "messages.*.takes": { type: "number", description: "How long a message takes to arrive" },
    "marks.*.time": { type: "number", description: "Where a dashed time line sits" },
  },
  beats: {
    describe: "Actors by id, and messages by id (or m1, m2, … in order): appear, draw, highlight",
    parts: (s) => {
      const st = s as { actors?: { id: string }[]; messages?: { id?: string }[] };
      return Object.fromEntries([...(st.actors ?? []).map((a) => [a.id, SHOW]), ...(st.messages ?? []).map((m, i) => [m.id ?? `m${i + 1}`, SHOW])]);
    },
  },
  model: {
    models: "Messages sent one after another between a few parties, each taking a set time to arrive; time runs down the page.",
    assumes: [
      "Each message starts only once the one before has arrived.",
      "A message that takes little or no time keeps a little room above its arrow for its words; no time passes there.",
      "Each message takes its given time; real delays vary from one message to the next.",
    ],
    cannotShow: ["Messages that overlap in time, as real exchanges often do.", "Queues, losses and retries."],
  },
  example: {
    actors: [
      { id: "browser", label: "Your browser" },
      { id: "server", label: "Web server" },
    ],
    messages: [
      { from: "browser", to: "server", label: "SYN", takes: 80 },
      { from: "server", to: "browser", label: "SYN-ACK", style: "reply", takes: 80 },
      { from: "browser", to: "server", label: "ACK, GET /", takes: 80 },
      { from: "server", to: "browser", label: "the page", style: "reply", takes: 80 },
    ],
    at: 2.5,
    marks: [{ time: 250, label: "Your guess" }],
  },
});
