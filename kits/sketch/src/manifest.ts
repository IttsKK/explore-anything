import { defineKit } from "@explore/protocol";
import { drawing } from "./drawing/spec.ts";

export { drawing };

const sketch = defineKit({
  id: "sketch",
  name: "Sketch",
  version: "0.1.0",
  goodFor: ["the real thing: machines, organs, vehicles, plants and pipework, maps, layouts", "parts that move, turn or fade with a value, or the learner drags", "grids and boards: charts, tables, seating plans"],
  teaching: [
    "Draw the real thing with sketch.drawing (the truck with its wheels and pedals, the plant with its boiler, pipes and coil): shapes placed in your own units on a frame, with a math.plot beside it for the numbers. The physics stays in lesson values and formulas, and the drawing follows them. When a kit models the idea (physics for motion, camera for a lens), use that kit.",
    "Make it move: lesson values in its numbers ({\"=\": \"beat\"} in a path's points, a group's rotate, a dot's x), so one played or dragged value moves the whole picture. Give ids to anything a later step changes, so it glides rather than redraws.",
    "Colour: tone says what a part means (accent what's live, accent-2 the other kind beside it, ok, warn); hue paints a real thing its real colour (a red apple, green leaves, skin, copper) with fill 'solid'. Use hues for the objects and keep accent for the one part the step is about, so the eye still knows where to look. Only when colour itself is the subject (a palette, mixing light, contrast), rgb: [r, g, b] paints an exact screen colour, live from formulas; words in it have no halo, so contrast shows true.",
    "A handle whose x or y is a bare value ({\"=\": \"sx\"}) can be dragged, and goals can check that value. focus lights up the parts a step is about; note says what the drawing simplifies.",
    "Explain first, then let them explore: the step text says what each part is in plain words before asking for any action. details lets the learner tap a part (or its button under the drawing) to read two sentences about it, at their own pace; use it for depth on demand instead of a quiz, and keep every detail true at any value.",
  ],
  components: [drawing],
});

export default sketch;
