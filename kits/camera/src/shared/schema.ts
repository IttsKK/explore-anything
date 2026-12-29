import { z } from "zod";
import { KINDS } from "./kinds.ts";

/** The fields both camera components share, so one lesson value moves both views. */

export const Tone = z
  .enum(["ink", "accent", "accent-2", "muted", "ok", "warn"])
  .describe("Colour by meaning: 'ink' the main thing, 'accent' what's live or the one to watch, 'accent-2' a second subject beside it, 'muted' context, 'ok' right or reached, 'warn' a problem");

const Id = z.string().regex(/^[A-Za-z]\w*$/, "Use a short name like person, tree or lamp1").max(24);

export const Camera = z
  .object({
    aperture: z
      .number()
      .min(0.95)
      .max(32)
      .default(4)
      .describe("f-number N, 0.95–32: small is wide open (f/1.4: shallow focus, lots of light), large is stopped down (f/16). Sliders are linear, so step it in stops: define a value a from 1 (f/1.4) to 8 (f/16), a formula N: \"2^(a/2)\", and set aperture {\"=\": \"N\"}. When the aperture moves but brightness isn't the point, compensate the shutter (see shutter)"),
    shutter: z
      .number()
      .min(1 / 8000)
      .max(30)
      .default(1 / 250)
      .describe("Shutter time in seconds, 1/8000 to 30, e.g. 0.004 for 1/250. Drive it in stops: a formula t: \"2^(-sh)\" with sh from 0 (1 s) to 13 (1/8000); show it as 1/x with a formula \"2^sh\" formatted \"1/0 s\". To keep exposure right while the aperture moves, make it a formula of the f-number: \"N^2 / 2^ev\" (ev = scene light + log2(ISO/100))"),
    iso: z.number().min(50).max(409600).default(100).describe("Sensor gain, 50–409600: each doubling is one stop brighter and grainier. Drive it in stops: {\"=\": \"100*2^g\"}"),
    focal: z.number().min(8).max(800).default(50).describe("Focal length in mm, 8–800: 24 wide, 50 normal, 200 telephoto (on full frame)"),
    focus: z
      .number()
      .min(0.05)
      .max(100000)
      .default(3)
      .describe("Focusing distance in metres; 1000 or more is infinity. Closer than 10 × the focal length (0.5 m at 50 mm) it stops at the lens's closest focus. Match it to a subject's distance to make that subject sharp"),
    sensor: z
      .number()
      .min(4)
      .max(60)
      .default(36)
      .describe("Sensor width in mm (3:2): 36 full frame, 23.6 APS-C, 17.3 Micro Four Thirds, 13.2 one-inch, 9.8 phone. Smaller crops the view and deepens focus"),
  })
  .prefault({})
  .describe("The camera's settings. Every number can be live; give both camera components the same formulas so one slider moves both");

export const Subject = z.object({
  id: Id.describe("Names the subject for rays, goals (subjects.<id>.sharp) and tap summaries, e.g. 'person'"),
  kind: z
    .enum(KINDS)
    .describe("What it is, at its real size: 'person' (1.7 m), 'cyclist', 'tree' (6 m), 'lamp' (a street lamp whose light turns into a disc of bokeh), 'flower', 'bird', 'car' or 'house'"),
  distance: z.number().min(0.05).max(10000).describe("How far from the camera, in metres, e.g. 2 for a portrait, 15 for trees behind. May be live"),
  x: z.number().min(-1000).max(1000).default(0).describe("Metres left (−) or right (+) of the centre line, e.g. -1.5. May be live"),
  speed: z.number().min(-100).max(100).default(0).describe("Sideways speed in m/s (+ to the right), for motion blur: 1.5 walking, 6 a cyclist, 15 a car in town. May be live"),
  tone: Tone.optional().describe("Tints the subject in the photo and colours its rays in the diagram. Omit for its natural colours in the photo (rays then take accent, ink, muted in order)"),
  label: z.string().max(24).optional().describe("Its name in the diagram, a word or two, e.g. 'Anna'; defaults to the kind"),
});

export const Subjects = z
  .array(Subject)
  .min(1)
  .max(6)
  .describe("What's in front of the camera, 1–6, each at its own distance. Keep the same ids across steps so they stay put")
  .superRefine((list, ctx) => {
    const ids = list.map((s) => s.id);
    for (const d of ids.filter((id, i) => ids.indexOf(id) !== i)) ctx.addIssue({ code: "custom", message: `Duplicate subject id "${d}"; give each subject its own id` });
  });

export type CameraState = z.output<typeof Camera>;
export type SubjectState = z.output<typeof Subject>;
export type ToneName = z.output<typeof Tone>;

/** The tone a subject's rays use in the diagram: its own, else accent, ink, muted by position. */
export const rayTone = (s: SubjectState, index: number): ToneName => s.tone ?? (["accent", "ink", "muted"] as const)[index % 3]!;
