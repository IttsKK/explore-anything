import { defineKit } from "@explore/protocol";
import { drill } from "./drill/spec.ts";
import { guide } from "./guide/spec.ts";
import { look } from "./look/spec.ts";

export { guide, drill, look };

const cube = defineKit({
  id: "cube",
  name: "Rubik's Cube",
  version: "0.1.0",
  goodFor: ["solving or learning to solve a Rubik's Cube", "a cube technique, algorithm or pattern", "scans the learner's own cube with the camera and guides them turn by turn"],
  teaching: [
    "Solving or learning to solve a Rubik's Cube uses cube.guide. It scans their cube, plans every turn, and in learn gives each piece as a task to try first, with the turns when they ask, so write no turns, controls or readouts yourself. For \"help me solve this\" or a pattern: open_lesson with figures: true and this one component, a one-line caption, and start: mine.",
    "Solving it: goal learn unless they only want it done (solve); method: pairs when F2L comes up at all. That one guide is the whole F2L lesson, from the cross to both ways a pair goes in, on their own pairs: add no example steps before it, and don't split it over steps. They know the cross, or are relearning: know: [\"White cross\"], so it starts at their first pair and goes on through the last layer's algorithms, each taught when it comes up. Then drills for what needed help: a chapter of cube.drill, f2l, then one a technique. A technique on its own: goal technique; their own cube is brought to the spot where the technique finishes it. To teach a technique in a lesson, first show what it moves (from: solved, start: solved), then use it on their cube. Not for F2L or the last layer on a mixed cube: setting it up alone takes about 20 turns.",
    "Practising one thing (\"just drill flipped pairs\", \"help me spot pairs faster\", \"I only want Sune\") is cube.drill, not a whole solve: pick topic, cases, rounds, and on: mine when they have a cube. read_activity gives how each case went, so make the next set from the ones that needed help. cube.look points at pieces and turns the view while you explain, before a drill.",
  ],
  components: [guide, drill, look],
});

export default cube;
