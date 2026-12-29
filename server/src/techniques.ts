import connectedParts from "../../kits/sketch/examples/connected-parts.json";
import linkedMotion from "../../kits/sketch/examples/linked-motion.json";

// Each technique comes from a playable example that runs through Sketch's gates.
export const techniques = {
  "connected-parts": {
    terms: ["pipe", "valve", "conduit", "circulation", "airflow", "duct"],
    use: "Use sketch.drawing for physical systems. Draw recognizable parts, connect them with directed paths and show energy transfers separately.",
    step: connectedParts.steps[0],
  },
  "linked-motion": {
    terms: ["mechanism", "piston", "crank", "engine", "motion", "linkage"],
    use: "Drive the subject and its readout from the same value. Use a group when several parts travel together.",
    step: linkedMotion.steps[0],
  },
};

export const techniqueIds = Object.keys(techniques) as [keyof typeof techniques, ...(keyof typeof techniques)[]];
