import { defineKit } from "@explore/protocol";
import { live } from "./live/spec.ts";

export { live };

const scene = defineKit({
  id: "scene",
  name: "Live scenes",
  version: "0.1.0",
  goodFor: ["crowds, queues and chains where the pattern comes out of each one's rule", "interactions the learner causes and watches play out", "simulations written for this one question, drawn with Explore Anything's parts"],
  teaching: ["Write it with write_step's live field. Get the guide first: list_kits({component:\"Live\"}). Its toolboxes (list_kits({component:\"Live.plot\"})) own the hard parts: use them instead of deriving the physics or drawing axes."],
  components: [live],
});

export default scene;
