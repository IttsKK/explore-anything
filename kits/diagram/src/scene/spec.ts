import { defineComponent, type BeatVerb } from "@explore/protocol";

const SHOW: readonly BeatVerb[] = ["appear", "draw", "highlight"];
import { z } from "zod";
import { quoted } from "./words.ts";

/** The most items a group holds: enough for arrays and fractions, few enough to stay countable. */
export const MAX_ITEMS = 60;

const Id = z.string().regex(/^[A-Za-z]\w*$/, "Use a short name like people, coins or g1").max(24);
const Label = z.string().max(24);
const Tone = z
  .enum(["ink", "accent", "accent-2", "muted", "ok", "warn"])
  .describe("Colour by meaning: 'ink' the main thing, 'accent' what's live or newest, 'accent-2' a second kind beside accent (the other team, the other species), 'muted' context and old states, 'ok' right or reached, 'warn' wrong or a problem");
const Count = z.number().min(0).max(MAX_ITEMS);

export const LAYOUTS = ["row", "column", "grid", "steps", "circle", "pile"] as const;
export const SHAPES = ["dot", "person", "coin", "square", "card", "star"] as const;
export const PATTERNS = ["all-pairs", "rounds", "chain", "ring", "star", "one-to-one", "list"] as const;

const Group = z.object({
  id: Id.describe("Names the group, for links, notes and {id} in text"),
  count: Count.describe('How many items, rounded to a whole number. Make it live ({"=": "n"}) to grow or shrink the group with a lesson value'),
  layout: z
    .enum(LAYOUTS)
    .default("row")
    .describe("'row' or 'column' lines them up (wrapping when long); 'grid' is an array in rows (multiplication); 'steps' is a staircase, rows of k, k−1 … 1 from the top (4 + 3 + 2 + 1 = 10: sums, triangular numbers, each newcomer adding one fewer); 'circle' spaces them round a ring from the top (handshakes, round-robins, networks); 'pile' is a loose heap (before sharing out or counting)"),
  columns: z.number().int().min(1).max(20).optional().describe("Items per row in a 'grid', e.g. 4 for 3 rows of 4; defaults to a near-square"),
  shape: z
    .enum(SHAPES)
    .default("dot")
    .describe("What each item looks like: 'person' for people (handshakes, teams), 'coin' for money, 'card' for cards or tickets, 'square' for arrays and tiles, 'star' for prizes, 'dot' for anything else"),
  tone: Tone.default("accent"),
  label: Label.optional().describe("Shown under the group; {id} writes a live count, e.g. '{kids} children'"),
  itemLabels: z.enum(["none", "numbers", "letters"]).default("none").describe("Names each item 1, 2, 3… or A, B, C…, e.g. people in a handshake problem"),
  rowLabels: z
    .enum(["none", "numbers", "letters"])
    .default("none")
    .describe("Names each row of a 'steps' or 'grid' 1, 2, 3… or A, B, C… at its left: whose row it is (in a handshake staircase, A's new handshakes, then B's), or which row of an array"),
  filled: z
    .union([Count, z.literal("staircase")])
    .optional()
    .describe(
      "Only the first this many items are solid; the rest are hollow outlines. For fractions (3 of 8), chances and counting off; may be live. 'staircase' (a 'grid') makes the top-right staircase solid, so the rectangle splits into two equal staircases: n rows of n − 1 is n(n − 1)/2 handshakes twice over (each person's row: new ones solid, repeats hollow); n rows of n + 1 is 1 + 2 + … + n twice",
    ),
});

const Link = z.object({
  id: Id.describe("Names the link set, for {id} in text (how many are drawn)"),
  in: Id.describe("The group whose items are linked"),
  to: Id.optional().describe("Another group: links then run from items of 'in' to items of 'to'"),
  pattern: z
    .enum(PATTERNS)
    .default("all-pairs")
    .describe(
      "Within one group: 'all-pairs' joins every two items (handshakes, a round-robin), 'rounds' the same games split into rounds where nobody plays twice (a fixture list; give 'round' to show one round at a time), 'chain' each to the next, 'ring' a chain closed into a loop, 'star' item 1 to every other. With 'to': 'all-pairs' joins every item to every item, 'one-to-one' pairs them off in order, 'star' joins item 1 to all of 'to'. 'list' joins just the 'pairs' given",
    ),
  pairs: z
    .array(z.tuple([z.number().int().min(1).max(MAX_ITEMS), z.number().int().min(1).max(MAX_ITEMS)]))
    .max(MAX_ITEMS)
    .optional()
    .describe("For 'list': item numbers to join, counting from 1, e.g. [[1, 2], [2, 4]]. With 'to', the second number is an item of 'to'"),
  shown: z
    .number()
    .min(0)
    .optional()
    .describe(
      "How many links to draw, in the pattern's order; omit to draw them all. All-pairs goes person by person: A–B, A–C, … A–E, then B–C, … Make it live with a played lesson value to reveal them one at a time; the newest is highlighted",
    ),
  round: z
    .number()
    .optional()
    .describe(
      "For 'rounds': show just this round's games, counting from 1 (0 shows none). Make it live ({\"=\": \"r\"}) with a slider from 1 to the number of rounds (n − 1 for an even count, n for odd) and the games turn round the circle from one round to the next. With an odd count one item sits each round out (a bye) and is dimmed. Omit to draw every game, round by round",
    ),
  focus: z
    .number()
    .min(0)
    .optional()
    .describe(
      "Isolates one item's links: its item number, counting from 1 (0 for none). Its links stay bright, the rest fade back. For 'one person first': focus on 1, then let the learner tap others. May be live ({\"=\": \"who\"}); a tap writes the value",
    ),
  tap: z
    .boolean()
    .default(true)
    .describe("For 'all-pairs' and 'rounds' within a group: the learner can tap an item to isolate its links, and tap it again (or the background) to see them all. Off for a scene that is only looked at"),
  style: z.enum(["line", "dashed", "arrow"]).default("line").describe("'arrow' points from the first item of each pair to the second"),
  tone: Tone.default("muted").describe("Colour of links once drawn; the newest of a reveal is always accent"),
});

const Note = z.object({
  text: z.string().min(1).max(40).describe("A few words; {id} writes a group's live count or how many of a link set's links are drawn"),
  group: Id.optional().describe("Sits by this group; otherwise across the whole scene"),
  place: z.enum(["above", "below"]).default("below").describe("Above or below its group; without 'group', at the top or bottom of the scene"),
  tone: Tone.default("muted"),
});

const State = z
  .object({
    groups: z.array(Group).min(1).max(4).describe("Sets of things, side by side (or stacked in a tall panel), all drawn at one size so they compare"),
    links: z.array(Link).max(4).default([]).describe("Lines between items: handshakes, games, roads, matches"),
    notes: z.array(Note).max(3).default([]).describe("Short lines of text by a group or across the scene, e.g. '{shakes} handshakes so far'. Hidden when display.labels is off"),
  })
  .superRefine((s, ctx) => {
    const groups = new Set(s.groups.map((g) => g.id));
    const ids = [...s.groups.map((g) => g.id), ...s.links.map((l) => l.id)];
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    const listGroups = () => [...groups].map((g) => `"${g}"`).join(", ");

    for (const d of ids.filter((id, i) => ids.indexOf(id) !== i)) issue([], `Duplicate id "${d}"; groups and link sets each need their own`);
    s.links.forEach((l, i) => {
      if (!groups.has(l.in)) issue(["links", i, "in"], `No group "${l.in}"; groups are ${listGroups()}`);
      if (l.to !== undefined && !groups.has(l.to)) issue(["links", i, "to"], `No group "${l.to}"; groups are ${listGroups()}`);
      if (l.to === l.in) issue(["links", i, "to"], "'to' must be another group; for links within one group, leave 'to' out");
      if (l.to !== undefined && (l.pattern === "chain" || l.pattern === "ring")) issue(["links", i, "pattern"], `'${l.pattern}' links items within one group; leave 'to' out, or use 'all-pairs', 'one-to-one', 'star' or 'list'`);
      if (l.to !== undefined && l.pattern === "rounds") issue(["links", i, "pattern"], "'rounds' splits the games within one group into rounds; leave 'to' out");
      if (l.round !== undefined && l.pattern !== "rounds") issue(["links", i, "round"], "'round' goes with pattern 'rounds'");
      if (l.to === undefined && l.pattern === "one-to-one") issue(["links", i, "pattern"], "'one-to-one' pairs items of two groups; give 'to'");
      if (l.pattern === "list" && !l.pairs?.length) issue(["links", i, "pairs"], "'list' needs pairs, e.g. [[1, 2], [2, 3]]");
      if (l.pattern !== "list" && l.pairs) issue(["links", i, "pairs"], "'pairs' goes with pattern 'list'");
      l.pairs?.forEach(([a, b], j) => {
        if (l.to === undefined && a === b) issue(["links", i, "pairs", j], `[${a}, ${b}] joins an item to itself`);
      });
    });
    const known = new Set(ids);
    const checkText = (text: string | undefined, path: (string | number)[]) => {
      for (const id of quoted(text ?? "")) if (!known.has(id)) issue(path, `{${id}} isn't a group or link set`);
    };
    s.groups.forEach((g, i) => checkText(g.label, ["groups", i, "label"]));
    s.notes.forEach((n, i) => {
      checkText(n.text, ["notes", i, "text"]);
      if (n.group !== undefined && !groups.has(n.group)) issue(["notes", i, "group"], `No group "${n.group}"; groups are ${listGroups()}`);
    });
  });

const Display = z.object({
  labels: z.boolean().default(true).describe("Group names, item names and notes"),
});

export type SceneState = z.output<typeof State>;
export type SceneDisplay = z.output<typeof Display>;
export type Group = SceneState["groups"][number];
export type LinkSet = SceneState["links"][number];
export type SceneNote = SceneState["notes"][number];
export type ToneName = z.output<typeof Tone>;

export const scene = defineComponent({
  type: "scene",
  title: "Diagram scene",
  goodFor: [
    "counting things and pairs",
    "handshakes, round-robins and networks",
    "groups, sharing out and arrays",
    "fractions and chances as filled tokens",
    "chains and sequences",
    "a small hands-on version before the graph or formula",
  ],
  state: State,
  display: Display,
  size: { cols: 4, rows: 3 },
  minWidth: 240,
  beats: {
    describe: "Groups by id (their items and words), link sets by id: appear, draw, highlight",
    parts: (s) => {
      const st = s as { groups?: { id: string }[]; links?: { id: string }[] };
      return Object.fromEntries([...(st.groups ?? []), ...(st.links ?? [])].map((x) => [x.id, SHOW]));
    },
  },
  properties: {
    "groups.*.count": { type: "number", description: "How many items a group has (whole)" },
    "groups.*.filled": { type: "number", description: "How many of a group's items are solid, when it has 'filled'" },
    "links.*.shown": { type: "number", description: "How many of a link set's links are drawn" },
    "links.*.total": { type: "number", description: "How many links the whole pattern makes, e.g. 10 for all pairs of 5" },
    "links.*.round": { type: "number", description: "For 'rounds' with 'round': the round shown (0 for none)" },
    "links.*.rounds": { type: "number", description: "For 'rounds': how many rounds the schedule needs (n − 1 even, n odd)" },
    "links.*.bye": { type: "number", description: "For 'rounds' with 'round': the item number sitting this round out (0 when everyone plays)" },
    "links.*.focus": { type: "number", description: "The item whose links are isolated (0 for none)" },
    "links.*.focused": { type: "number", description: "How many drawn links touch the isolated item" },
  },
  inputs: {
    "groups.*.count": { type: "number", description: "A group's item count" },
    "groups.*.filled": { type: "number", description: "How many items are solid (when the group has 'filled')" },
    "links.*.shown": { type: "number", description: "How many links are drawn (when the set has 'shown')" },
    "links.*.round": { type: "number", description: "Which round a 'rounds' set shows (when it has 'round')" },
    "links.*.focus": { type: "number", description: "Which item's links are isolated (when the set has 'focus')" },
  },
  example: {
    groups: [{ id: "people", count: 5, layout: "circle", shape: "person", itemLabels: "letters" }],
    links: [{ id: "shakes", in: "people", pattern: "all-pairs", shown: 4 }],
  },
});
