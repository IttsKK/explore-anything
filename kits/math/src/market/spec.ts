import { exprIssue } from "@explore/kit-core";
import { defineComponent } from "@explore/protocol";
import { z } from "zod";
import { Display as PlotDisplay, Param } from "../plot/spec.ts";
import { Label, Range, Tone } from "../shared/zod.ts";
import { bindMarket, equilibrium, scheduleNames } from "./model.ts";

/** p is the price; t, x and q would clash with the plot it draws through or read as quantity. */
const RESERVED = new Set(["p", "q", "t", "x", "pi", "e", "tau"]);

const schedule = (who: string, eg: string, label: string, tone: "accent" | "accent-2") =>
  z.object({
    q: z.string().min(1).describe(`How many ${who} at price p, in p and any params, e.g. '${eg}'. Written once: the curve, equilibrium and shortage all come from it`),
    label: Label.default(label).describe(`Defaults to ${label}: the curve's name`),
    tone: Tone.unwrap().default(tone).describe(`Defaults to ${tone}`),
  });

const State = z
  .object({
    demand: schedule("buyers want", "100 - 10*p", "Demand", "accent").describe("Quantity demanded as a function of price; falls as p rises"),
    supply: schedule("sellers offer", "10*p", "Supply", "accent-2").describe("Quantity supplied as a function of price; rises as p rises"),
    params: z
      .record(z.string(), Param)
      .default({})
      .describe('Named numbers the schedules use, e.g. a demand shift {"s": {"value": {"=": "s"}, "min": 0, "max": 40}} in "100 + s - 10*p": the curve glides as s moves. Not p, q, t, x, pi, e or tau'),
    ceiling: z
      .number()
      .optional()
      .describe('A legal maximum price. Below the equilibrium it binds: the price is held there, sellers bring less, buyers want more, and the gap is a shortage. At or above it, it changes nothing. May be live ({"=": "c"})'),
    xRange: Range.describe("The quantities shown, [min, max]"),
    yRange: Range.describe("The prices shown, [min, max]. The equilibrium is looked for in this range; one starting above 0 still shows the quantity axis, along its bottom"),
    xLabel: Label.default("Quantity").describe("Defaults to Quantity: what the x axis counts, e.g. 'Apples'"),
    yLabel: Label.default("Price").describe("Defaults to Price: the y axis's name, e.g. 'Price ($)'"),
    equilibriumLabel: Label.default("E").describe("Defaults to E: the equilibrium point's name; \"\" for none"),
    ceilingLabel: Label.default("Price ceiling").describe("The ceiling line's name, 'Price ceiling' unless set"),
    shortageLabel: z.string().min(1).max(32).default("shortage").describe("Defaults to shortage: the note on the gap when the ceiling binds"),
  })
  .superRefine((s, ctx) => {
    for (const n of Object.keys(s.params)) {
      if (!/^[a-zA-Z]\w*$/.test(n) || RESERVED.has(n)) ctx.addIssue({ code: "custom", path: ["params", n], message: `"${n}" can't be a param name` });
    }
    const names = scheduleNames(s);
    let ok = true;
    for (const side of ["demand", "supply"] as const) {
      const issue = exprIssue(s[side].q, names);
      if (issue) {
        ok = false;
        ctx.addIssue({ code: "custom", path: [side, "q"], message: issue });
      }
    }
    if (!ok) return;
    const market = bindMarket(s);
    const [p0, p1] = s.yRange;
    // Checked at the params' current values: demand never rises with price, supply never falls.
    for (const [side, sign] of [["demand", -1], ["supply", 1]] as const) {
      const f = market[side];
      let last: number | undefined;
      for (let k = 0; k <= 40; k++) {
        const q = f(p0 + ((p1 - p0) * k) / 40);
        if (!Number.isFinite(q)) continue;
        if (last !== undefined && sign * (q - last) < -1e-9 * (1 + Math.abs(last))) {
          ctx.addIssue({ code: "custom", path: [side, "q"], message: side === "demand" ? "Demand must fall (or stay flat) as p rises" : "Supply must rise (or stay flat) as p rises" });
          break;
        }
        last = q;
      }
    }
    if (!equilibrium(market, s.yRange)) ctx.addIssue({ code: "custom", path: ["yRange"], message: `Demand and supply don't meet at any price in yRange [${p0}, ${p1}]: widen it or check the schedules` });
  });

const Display = PlotDisplay.omit({ equalAxes: true, sliders: true }).extend({
  sliders: z.boolean().default(true).describe("Sliders for params and a fixed ceiling; one a lesson value drives never gets one, since the lesson already controls it"),
});

export type MarketState = z.output<typeof State>;
export type MarketDisplay = z.output<typeof Display>;

export const market = defineComponent({
  type: "market",
  title: "Market (supply and demand)",
  goodFor: ["supply and demand: the equilibrium price and quantity", "price ceilings: binding or not, and the shortage", "demand or supply shifts and where the price settles"],
  aliases: ["economics", "equilibrium", "price control", "rent control", "shortage"],
  state: State,
  display: Display,
  size: { cols: 4, rows: 3 },
  minWidth: 320,
  model: {
    models: "A competitive market: price settles where quantity demanded equals quantity supplied; a price ceiling below that holds the price down and the short side (sellers) sets how much trades.",
    assumes: ["Demand falls and supply rises with price", "Everyone pays one price", "At a binding ceiling, sellers bring only what they would at that price"],
    cannotShow: ["Price floors, taxes or subsidies", "Consumer and producer surplus or deadweight loss areas", "Queues, black markets or how the shortage is rationed", "Time to adjust"],
  },
  properties: {
    "equilibrium.price": { type: "number", description: "Where demand meets supply (no ceiling)", predictable: true },
    "equilibrium.quantity": { type: "number", description: "Quantity traded at the equilibrium", predictable: true },
    price: { type: "number", description: "The price charged: the ceiling when it binds, else the equilibrium price" },
    demanded: { type: "number", description: "Quantity buyers want at that price" },
    supplied: { type: "number", description: "Quantity sellers offer at that price" },
    traded: { type: "number", description: "Quantity that changes hands: the smaller of demanded and supplied" },
    shortage: { type: "number", description: "Demanded minus supplied at a binding ceiling; 0 when it doesn't bind", predictable: true },
    binding: { type: "boolean", description: "Whether the ceiling is below the equilibrium price" },
  },
  inputs: {
    ceiling: { type: "number", description: "The ceiling price" },
    "params.*.value": { type: "number", description: "A param's value (kept within its min and max)" },
  },
  example: {
    demand: { q: "100 - 10*p" },
    supply: { q: "10*p" },
    ceiling: 3,
    xRange: [0, 110],
    yRange: [0, 10],
    xLabel: "Apples",
  },
});
