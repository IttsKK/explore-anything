import { defineComponent } from "@explore/protocol";
import { z } from "zod";
import { CAMERA_MODEL } from "../shared/model.ts";
import { Camera, Subjects } from "../shared/schema.ts";
import { BACKDROPS } from "./backdrops.ts";

const State = z.object({
  camera: Camera,
  subjects: Subjects,
  backdrop: z
    .enum(BACKDROPS)
    .default("park")
    .describe("The scenery behind: 'park' (trees and lawn, daylight), 'street' (buildings and a road), 'night' (a city at night with string lights that turn into bokeh), 'studio' (a paper backdrop 6 m back), 'plain' (a flat wall)"),
  light: z
    .number()
    .min(-6)
    .max(17)
    .optional()
    .describe("How bright the scene is, as EV at ISO 100: 15 sunny, 12 overcast, 8 a bright room, 5 a room at night, 2 a street at night. Defaults to the backdrop's own (park 14, street 12, night 3, studio 9, plain 12). May be live, e.g. dusk falling"),
});

const Display = z.object({
  settings: z.boolean().default(true).describe("The settings strip under the photo, as a camera prints them: f/2.8 · 1/250 · ISO 400"),
  meter: z.boolean().default(true).describe("The exposure meter: a −3…+3 scale with a marker for how many stops over or under"),
});

export type PhotoState = z.output<typeof State>;
export type PhotoDisplay = z.output<typeof Display>;

export const photo = defineComponent({
  type: "photo",
  title: "Camera photo",
  goodFor: [
    "why a wide aperture blurs the background (bokeh)",
    "depth of field and focus",
    "the exposure triangle: aperture, shutter, ISO",
    "freezing or blurring motion",
    "grain in low light",
    "what focal length and sensor size do to the picture",
  ],
  state: State,
  display: Display,
  size: { cols: 4, rows: 3 },
  minWidth: 240,
  properties: {
    exposure: { type: "number", description: "Stops over (+) or under (−) a correct exposure; 0 is right" },
    highlightsClipped: { type: "boolean", description: "The brightest parts have gone pure white (over about +1 stop)" },
    shadowsCrushed: { type: "boolean", description: "The darkest parts have gone black (under about −3 stops)" },
    noise: { type: "number", description: "Relative grain, %: about 0.5 at ISO 100 on full frame, 4 at ISO 6400" },
    "dof.near": { type: "number", description: "Nearest sharp distance, m" },
    "dof.far": { type: "number", description: "Farthest sharp distance, m; null when sharp to infinity" },
    "dof.depth": { type: "number", description: "Depth of field, m; null when it runs to infinity" },
    "dof.toInfinity": { type: "boolean", description: "Sharp all the way to the horizon" },
    fov: { type: "number", description: "Horizontal angle of view, degrees" },
    cropFactor: { type: "number", description: "Full-frame width ÷ sensor width: 1 full frame, 1.5 APS-C, about 3.7 a phone" },
    hyperfocal: { type: "number", description: "Focus here and everything from half this distance to infinity is sharp, m" },
    "subjects.*.blur": { type: "number", description: "A subject's blur spot as % of the frame's width" },
    "subjects.*.sharp": { type: "boolean", description: "The subject's blur spot is within the sharpness limit" },
    "subjects.*.smear": { type: "number", description: "How far a moving subject smears during the shutter, % of the frame's width" },
    "subjects.*.frozen": { type: "boolean", description: "The subject's motion smear is within the sharpness limit" },
    "subjects.*.fills": { type: "number", description: "How much of the frame's height the subject spans, %; over 100 is cropped" },
    "subjects.*.inFrame": { type: "boolean", description: "Any of the subject is in the picture" },
    "subjects.*.topInFrame": { type: "boolean", description: "The subject's top (a person's head) is inside the picture, not cut off by the top edge. A portrait goal should require it" },
  },
  inputs: {
    "camera.aperture": { type: "number", description: "f-number" },
    "camera.shutter": { type: "number", description: "Shutter time, s" },
    "camera.iso": { type: "number", description: "ISO" },
    "camera.focal": { type: "number", description: "Focal length, mm" },
    "camera.focus": { type: "number", description: "Focus distance, m" },
    "camera.sensor": { type: "number", description: "Sensor width, mm" },
    light: { type: "number", description: "Scene brightness, EV at ISO 100" },
    "subjects.*.distance": { type: "number", description: "A subject's distance, m" },
    "subjects.*.x": { type: "number", description: "A subject's sideways position, m" },
    "subjects.*.speed": { type: "number", description: "A subject's sideways speed, m/s" },
  },
  model: CAMERA_MODEL,
  example: {
    camera: { aperture: 2, shutter: 1 / 2000, focal: 50, focus: 3 },
    light: 13,
    subjects: [
      { id: "person", kind: "person", distance: 3, x: 0.15 },
      { id: "tree", kind: "tree", distance: 14, x: -3.4 },
      { id: "lamp", kind: "lamp", distance: 8, x: 2.2 },
    ],
    backdrop: "park",
  },
});
