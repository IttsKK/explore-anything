import { defineComponent, defineKit } from "@explore/protocol";
import { z } from "zod";

/**
 * A prototype visual, for concept review only (never shipped). A builder sketches a kit's
 * visual as a small HTML page in `kits/<kit>/idea/`, and writes its example lessons as real
 * lesson JSON with this component standing in for the kit's. The reviewer then goes through
 * the lesson in the real lesson window, steps, predictions, sliders and goals included.
 */
const State = z.object({
  src: z
    .string()
    .regex(/^[a-z][a-z0-9-]*\/[\w./-]+\.html$/, 'Write "<kit>/<file>.html": a page in kits/<kit>/idea/, e.g. "camera/proto/aperture.html"')
    .refine((s) => !s.includes(".."), "Stay inside the kit's idea folder")
    .describe('The prototype page: "<kit>/<path>" under kits/<kit>/idea/, e.g. "camera/proto/aperture.html"'),
  values: z
    .record(z.string(), z.union([z.number(), z.string(), z.boolean()]))
    .default({})
    .describe('What the page draws from, by name. Make them live ({"=": "f"}) so sliders, plays and steps drive the page; a bare value name also takes the page\'s drags back'),
  label: z.string().max(60).optional().describe("A short name for the visual, read out to screen readers"),
});

export type ProtoState = z.output<typeof State>;

const frame = defineComponent({
  type: "frame",
  title: "Prototype visual",
  goodFor: ["standing in for a kit's visual while its concept is reviewed"],
  state: State,
  display: z.object({}),
  size: { cols: 4, rows: 3 },
  minWidth: 240,
  properties: {
    "out.*": { type: "number", description: "A number the page publishes, for goals and readouts" },
  },
  inputs: {
    "values.*": { type: "number", description: "A value the page draws from" },
  },
  model: {
    models: "A prototype of a visual that isn't built yet.",
    assumes: ["Whatever the prototype page assumes."],
    cannotShow: ["How the finished kit will look and behave in every detail."],
  },
  example: { src: "camera/proto/example.html", values: { f: 4 } },
});

export default defineKit({
  id: "proto",
  name: "Prototype",
  goodFor: ["concept review only"],
  components: [frame],
});
