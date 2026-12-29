import { defineKit } from "@explore/protocol";
import { scene } from "./scene/spec.ts";

export { scene };

const diagram = defineKit({
  id: "diagram",
  name: "Diagram",
  version: "0.1.0",
  goodFor: ["counted things: people, coins, cards, tokens", "in rows, grids, staircases and rings", "links between them revealed one at a time", "round-robin fixtures one round at a time"],
  teaching: [
    "Pairings (handshakes, round-robins, fixtures) build individual → whole → rounds in one scene: one person's links first (focus: 1 on an 'all-pairs' set; the text says tap anyone to see theirs), then focus 0 and the whole web, revealed with a played shown; then pattern 'rounds' with round live from a slider, step 1, from 1 to n − 1 (even n) or n (odd n: one dimmed bye a round), so each round's games turn round the ring. Fix the team count with set for scheduling. Expose only the round control then. Clamping a round slider makes it go dead. Explain one match counted by both opponents before dividing by two.",
    "Counting and small simulations start concrete with a diagram scene (diagram.scene): people, coins or cards in groups, rows, grids, staircases and rings, with links between them revealed one at a time by a played value (handshakes, round-robins, networks, sharing out, arrays, fractions as filled tokens). Then move to the graph or formula.",
  ],
  components: [scene],
});

export default diagram;
