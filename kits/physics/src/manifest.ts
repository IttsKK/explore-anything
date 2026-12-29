import { defineKit } from "@explore/protocol";
import { world } from "./world/spec.ts";

export { world };

const physics = defineKit({
  id: "physics",
  name: "Physics",
  version: "0.1.0",
  goodFor: ["bodies that move on their own, in real seconds", "falls, throws, ramps, orbits", "with graphs of the run over time"],
  teaching: [
    "A physics world (physics.world) runs on time: {\"=\": \"t\"}, with t from 0 to the world's until, step 0.01 and play: {}, in the step's controls: real seconds, and it scrubs back exactly.",
    "To compare, change one thing: a ghost (the same scene with one value different, e.g. {air: 1, label: 'with air'}), or a draggable launch with display keep: 3 so earlier throws stay as faint paths.",
    "Whole-run numbers (bodies.ball.lands, landX, peak, period, orbits) are known before it plays: bind them to values for readouts and answers, with ranges that cover them. Make until (and t's max) outlast the slowest landing, or its lands is null and the readout blank: in air a light body drifts down at its terminal speed. Goals check the 0/1 flags (landed, stopped, moved, orbits), not numbers that keep their last value.",
    "An estimate draws its guess: graph marks [{at: {\"=\": \"guess\"}, label: \"your guess\"}] for a time, a level for a speed or height. Give clean numbers to reason from (4.9 m takes 1 s) and a range wide enough for the likely wrong answers.",
    "A predict option's shows dashes that answer's run with a ghost: {ghost: {label: 'lands closer', path: 'ahead', bodies: {ball: {vx: 2}}}} (the right one's is {path: 'ahead'}). The reveal sets time to the moment that matters (the landing, half a lap).",
    "Size the world for watching: what the learner follows takes a second or more (an 8 m ramp, a small planet with pull 5). One scale both ways: in a tall drop, bodies side by side need metres between them. In a race to the ground give bounce: 0, so each stays where it lands. Reveals play in real time up to about 6 s, then faster.",
    "An orbit keeps going only while time does: give t a long max (60 s); dashed paths show one lap.",
  ],
  components: [world],
});

export default physics;
