import { defineComponent } from "@explore/protocol";
import { z } from "zod";
import { CAMERA_MODEL } from "../shared/model.ts";
import { opticsBeats } from "./beats.ts";
import { Camera, Subjects } from "../shared/schema.ts";

const State = z
  .object({
    camera: Camera.describe("The camera's settings; this view uses aperture, focal, focus and sensor (shutter and ISO don't change rays). Use the same formulas as the photo beside it"),
    subjects: Subjects,
    rays: z
      .array(z.string())
      .max(3)
      .optional()
      .describe("Ids of the subjects (up to 3) that send a cone of rays through the lens, e.g. ['person', 'tree']. Defaults to the first three"),
    focalMax: z
      .number()
      .min(8)
      .max(800)
      .default(100)
      .describe("The longest focal length this lesson will use, in mm, e.g. 200 for a zoom from 24 to 200. It fixes the drawing's scale so nothing rescales while the focal length moves"),
  })
  .superRefine((s, ctx) => {
    const ids = s.subjects.map((x) => x.id);
    (s.rays ?? []).forEach((id, i) => {
      if (!ids.includes(id)) ctx.addIssue({ code: "custom", path: ["rays", i], message: `No subject "${id}"; subjects are ${ids.map((x) => `"${x}"`).join(", ")}` });
    });
  });

const Display = z.object({
  labels: z.boolean().default(true).describe("Subject names, the distance scale, the focal length and the angle of view"),
  closeUp: z.boolean().default(true).describe("A round close-up of the sensor at true scale, where blur spots (fractions of a millimetre) and the sharpness limit become visible"),
  angle: z.boolean().default(true).describe("The angle-of-view wedge from the sensor's edges through the lens, labelled in degrees"),
  depthOfField: z.boolean().default(true).describe("The shaded band of distances that come out sharp, around the focus mark"),
});

export type OpticsState = z.output<typeof State>;
export type OpticsDisplay = z.output<typeof Display>;

export const optics = defineComponent({
  type: "optics",
  title: "Lens ray diagram",
  goodFor: [
    "why aperture changes blur: the cone of rays widens",
    "how focusing works: the lens moves",
    "depth of field as a band of sharp distances",
    "focal length and angle of view",
    "sensor size and crop factor",
    "how a lens, an eye or a projector forms an image",
  ],
  state: State,
  display: Display,
  size: { cols: 4, rows: 2 },
  minWidth: 280,
  beats: opticsBeats,
  properties: {
    imageDistance: { type: "number", description: "Lens-to-sensor distance, mm" },
    extension: { type: "number", description: "How far the lens moved out to focus, mm (0 at infinity)" },
    angle: { type: "number", description: "Horizontal angle of view, degrees" },
    "dof.near": { type: "number", description: "Nearest sharp distance, m" },
    "dof.far": { type: "number", description: "Farthest sharp distance, m; null when sharp to infinity" },
    "dof.depth": { type: "number", description: "Depth of field, m; null when it runs to infinity" },
    "dof.toInfinity": { type: "boolean", description: "Sharp all the way to the horizon" },
    "subjects.*.spot": { type: "number", description: "A subject's blur spot on the sensor, mm (sharp is under about 0.03 on full frame)" },
    "subjects.*.sharp": { type: "boolean", description: "The subject's blur spot is within the sharpness limit" },
    focusClamped: { type: "boolean", description: "Focus was asked closer than the lens can focus (10 × the focal length)" },
    sharpLimit: { type: "number", description: "The sharpness limit for this sensor, mm (its diagonal ÷ 1500)" },
  },
  inputs: {
    "camera.aperture": { type: "number", description: "f-number" },
    "camera.focal": { type: "number", description: "Focal length, mm" },
    "camera.focus": { type: "number", description: "Focus distance, m" },
    "camera.sensor": { type: "number", description: "Sensor width, mm" },
    "subjects.*.distance": { type: "number", description: "A subject's distance, m" },
  },
  model: CAMERA_MODEL,
  example: {
    camera: { aperture: 2.8, focal: 50, focus: 3 },
    subjects: [
      { id: "person", kind: "person", distance: 3 },
      { id: "tree", kind: "tree", distance: 15 },
    ],
  },
});
