import { defineKit } from "@explore/protocol";
import { chart } from "./chart/spec.ts";
import { sequence } from "./sequence/spec.ts";
import { distribution } from "./distribution/spec.ts";

export { chart, sequence, distribution };

const flow = defineKit({
  id: "flow",
  name: "Flow",
  version: "0.1.0",
  goodFor: ["parts joined by links, with tokens travelling between them", "networks, routes, cycles, states, decisions", "messages between parties over time", "a fixed amount shared out, then passed on in rounds"],
  teaching: [
    "When the route itself matters (packets, messages, money), use a flow chart (flow.chart): name the parts, join them, and send tokens along routes with one played value (fine step, e.g. 0.01). A token's `labels`, one per hop, change its words on the way; a link whose `up` is a bare value can be cut with a click, and a from/to token reroutes.",
    "The chart must make sense standing still, since a predict holds it until answered: draw the whole system from the first step, with what the learner reasons from on it (the parts, the numbers as node values), and keep the token or lit edge that settles the question for the reveal. Use `shown` only for a part the text introduces.",
    "Move everything that flows together on one played value: one moving piece among still ones reads as the only thing happening.",
    "A box is for a part whose shape doesn't matter, and the chart names the parts so the text needn't. When physical position matters, use a matching model or recipe. Use Sketch for missing visual parts.",
    "Use flow.distribution when a fixed amount is shared out (a stimulus, a budget, water) and maybe passed on in rounds (the multiplier, bank lending): let the learner drag the split (shares as bare values), play `at` (step 0.01, max 1 + rounds), and read `total`, `multiplier` or `limit` by binding them to values. For a simple split, use rounds:0 and one bare value with the other share equal to pool minus that value. Let the learner drag the divider directly. For one common spending rate use only top-level spend from the start. Recipient rates override it. Distinguish finite end from infinite limit.",
    "Use flow.sequence when timing matters (round trips, handshakes): a message's `takes` is its travel time, so a live delay ({\"=\": \"d\"}) tilts every arrow. Play `at` to watch it, and mark the learner's guess.",
  ],
  components: [chart, sequence, distribution],
});

export default flow;
