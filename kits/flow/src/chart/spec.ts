import { defineComponent, type BeatVerb } from "@explore/protocol";

const NODE_BEATS: readonly BeatVerb[] = ["appear", "draw", "highlight"];
const EDGE_BEATS: readonly BeatVerb[] = ["appear", "draw", "flow", "highlight"];
const TOKEN_BEATS: readonly BeatVerb[] = ["appear", "highlight"];
import { z } from "zod";
import { duplicateEdges, edgeId, hopsOf, listIds } from "./graph.ts";
import { Display, Edge, MAX_EDGES, MAX_NODES, MAX_TOKENS, Node, Token } from "./schema.ts";

const State = z
  .object({
    nodes: z.array(Node).min(1).max(MAX_NODES).describe("The parts, 1–14, each a box with a name. Declare them all up front, and reveal them with 'shown'"),
    edges: z.array(Edge).max(MAX_EDGES).default([]).describe("Arrows and links between nodes. The layout is automatic: no positions needed"),
    tokens: z
      .array(Token)
      .max(MAX_TOKENS)
      .default([])
      .describe("Things that travel along the edges: a request, a packet, heat, money, a branch pointer. Each moves along its route as its 'at' changes"),
    shown: z
      .number()
      .min(0)
      .optional()
      .describe(
        'How many nodes are drawn, in list order; omit to draw them all. Make it live ({"=": "n"}) to grow the chart one node at a time: each lands as the rest glide to make room. Edges appear once both ends are shown. Keep every part a step\'s question is about on screen: a chart with most of its parts still hidden looks unfinished',
      ),
    layout: z
      .enum(["flow", "ring"])
      .default("flow")
      .describe("'flow' lays the graph out in layers along the arrows (a process, a request, a network); 'ring' places nodes round a circle in list order (a cycle: a repeating process or state machine). In a ring, a node with a single link sits just outside, beside the node it joins"),
    direction: z
      .enum(["auto", "right", "down"])
      .default("auto")
      .describe("Which way a 'flow' layout runs. 'auto' runs right when it fits and down in a narrow window"),
  })
  .superRefine((s, ctx) => {
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    const ids = s.nodes.map((n) => n.id);
    const known = new Set(ids);
    const unknown = (id: string, path: (string | number)[]) => {
      if (!known.has(id)) issue(path, `No node "${id}"; nodes are ${listIds(ids)}`);
      return !known.has(id);
    };
    for (const d of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) issue(["nodes"], `Two nodes are called "${d}"; give each its own id`);

    let edgesOk = true;
    s.edges.forEach((e, i) => {
      if (unknown(e.from, ["edges", i, "from"]) || unknown(e.to, ["edges", i, "to"])) edgesOk = false;
    });
    // Default ids only clash for edges drawn twice, which is reported below.
    const eids = s.edges.map(edgeId);
    const named = new Set(s.edges.filter((e) => e.id !== undefined).map(edgeId));
    for (const d of new Set(eids.filter((id, i) => eids.indexOf(id) !== i && named.has(id)))) issue(["edges"], `Two edges are called "${d}"; give one its own id`);
    for (const [a] of duplicateEdges(s.edges)) {
      edgesOk = false;
      issue(["edges"], `Two edges between ${a.from} and ${a.to}; for a two-way link use one edge with style 'both', or one arrow each way (${a.from} → ${a.to} and ${a.to} → ${a.from})`);
    }

    const tids = s.tokens.map((t) => t.id);
    for (const d of new Set(tids.filter((id, i) => tids.indexOf(id) !== i))) issue(["tokens"], `Two tokens are called "${d}"; give each its own id`);
    s.tokens.forEach((t, i) => {
      const at = (k: string) => ["tokens", i, k];
      const pair = t.from !== undefined || t.to !== undefined;
      if (t.route && pair) issue(at("route"), "Give a token either 'route' (the nodes it visits, in order) or 'from' and 'to' (it takes the cheapest working path), not both");
      else if (!t.route && !pair) issue(at("route"), "Give the token a 'route' (the nodes it visits, in order, e.g. ['a', 'b', 'c']) or 'from' and 'to' (it finds the cheapest path)");
      else if (pair && (t.from === undefined || t.to === undefined)) issue(at(t.from === undefined ? "from" : "to"), "A least-cost token needs both 'from' and 'to'");
      if (t.label !== undefined && t.labels !== undefined) issue(at("labels"), "Use 'label' for words that stay the same, or 'labels' for words that change each hop, not both");
      if (t.from !== undefined) unknown(t.from, at("from"));
      if (t.to !== undefined) unknown(t.to, at("to"));
      if (!t.route) return;
      let bad = false;
      t.route.forEach((n, j) => (bad = unknown(n, ["tokens", i, "route", j]) || bad));
      if (bad || !edgesOk) return;
      const { missing } = hopsOf(s.edges, t.route);
      if (missing) issue(at("route"), `No edge between ${missing[0]} and ${missing[1]}; add one, or change the route`);
    });
  });

export type ChartState = z.output<typeof State>;
export type ChartDisplay = z.output<typeof Display>;
export type ChartNode = ChartState["nodes"][number];
export type ChartEdge = ChartState["edges"][number];
export type ChartToken = ChartState["tokens"][number];

export const chart = defineComponent({
  type: "chart",
  title: "Flow chart",
  goodFor: [
    "how a system works: parts and what flows between them",
    "a web request, packets crossing a network, routing round a cut cable",
    "cycles: repeating processes and state machines",
    "processes and flowcharts with decisions",
    "state machines and git branches",
  ],
  state: State,
  display: Display,
  size: { cols: 4, rows: 3 },
  minWidth: 260,
  properties: {
    shown: { type: "number", description: "How many nodes are drawn" },
    "nodes.*.reached": { type: "number", description: "1 once a token has arrived at the node, else 0" },
    "nodes.*.up": { type: "number", description: "1 if the node is working, 0 if it's down" },
    "edges.*.up": { type: "number", description: "1 if the link is working, 0 if it's cut" },
    "tokens.*.hop": { type: "number", description: "Whole hops the token has finished" },
    "tokens.*.hops": { type: "number", description: "How many hops its route has" },
    "tokens.*.arrived": { type: "number", description: "1 once the token has reached the end of its route" },
    "tokens.*.routed": { type: "number", description: "1 if a from/to token has a working path, 0 if every path is cut" },
    "tokens.*.cost": { type: "number", description: "The total cost of a from/to token's route; null when there's none" },
  },
  inputs: {
    shown: { type: "number", description: "How many nodes are drawn" },
    "tokens.*.at": { type: "number", description: "How many hops a token has travelled" },
    "nodes.*.lit": { type: "number", description: "Whether a node glows (0 or 1)" },
    "nodes.*.up": { type: "number", description: "Whether a node is working (0 or 1)" },
    "nodes.*.value": { type: "number", description: "The number shown in a node" },
    "edges.*.lit": { type: "number", description: "Whether an edge is highlighted (0 or 1)" },
    "edges.*.up": { type: "number", description: "Whether a link is working (0 or 1)" },
    "edges.*.cost": { type: "number", description: "A link's cost for least-cost routes" },
  },
  beats: {
    describe: "Nodes by id: appear, draw, highlight. Edges by id ('<from>-<to>' unless named): draw, flow (dots run along), highlight. Tokens by id: appear, highlight",
    parts: (s) => {
      const st = s as { nodes?: { id: string }[]; edges?: { from: string; to: string; id?: string }[]; tokens?: { id: string }[] };
      const out: Record<string, readonly BeatVerb[]> = {};
      for (const n of st.nodes ?? []) out[n.id] = NODE_BEATS;
      for (const e of st.edges ?? []) out[e.id ?? `${e.from}-${e.to}`] = EDGE_BEATS;
      for (const t of st.tokens ?? []) out[t.id] = TOKEN_BEATS;
      return out;
    },
  },
  model: {
    models: "What connects to what, and something moving between the parts along those connections, one hop at a time.",
    assumes: [
      "Boxes and arrows show connections, not distances or sizes.",
      "A token moves one hop per unit of its value, the same pace on every hop; real links differ in speed and delay.",
      "Least-cost routes are the cheapest path over working links, as routers inside one network choose (link-state routing, like OSPF).",
    ],
    cannotShow: [
      "Routing between networks on the real internet (BGP), which also follows business policy.",
      "Queues, congestion, dropped packets and retries.",
    ],
  },
  example: {
    nodes: [
      { id: "browser", label: "Your browser", sub: "laptop" },
      { id: "dns", label: "DNS resolver", shape: "store" },
      { id: "server", label: "Web server", shape: "store" },
    ],
    edges: [
      { from: "browser", to: "dns" },
      { from: "dns", to: "browser" },
      { from: "browser", to: "server" },
      { from: "server", to: "browser" },
    ],
    tokens: [
      {
        id: "req",
        route: ["browser", "dns", "browser", "server", "browser"],
        at: 0.55,
        labels: ["Where's example.com?", "93.184.216.34", "GET /", "the page"],
      },
    ],
  },
});
