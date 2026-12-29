import { defineComponent, defineKit } from "@explore/protocol";
import { z } from "zod";
import { Registry } from "../src/index.ts";

export const dial = defineComponent({
  type: "dial",
  title: "Dial",
  goodFor: ["testing"],
  state: z.object({ value: z.number().max(100).default(0), label: z.string().optional(), marks: z.array(z.object({ x: z.number() })).default([]) }),
  display: z.object({ ticks: z.boolean().default(true) }),
  size: { cols: 2, rows: 2 },
  minWidth: 200,
  properties: {
    value: { type: "number", description: "Dial value" },
    "marks.*.x": { type: "number", description: "Mark position", predictable: true },
    label: { type: "string", description: "Label" },
  },
  inputs: { value: { type: "number", description: "Dial value" }, label: { type: "string", description: "Label" } },
  actions: { spin: { description: "Spin it", reveals: true }, wobble: { description: "Wobble" } },
  example: { value: 1 },
});

export const testKit = defineKit({ id: "test", name: "Test", goodFor: ["tests"], components: [dial] });
export const registry = new Registry([testKit]);
