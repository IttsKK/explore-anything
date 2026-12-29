import { defineKit } from "@explore/protocol";
import { geometry } from "./geometry/spec.ts";
import { market } from "./market/spec.ts";
import { numberline } from "./numberline/spec.ts";
import { plot } from "./plot/spec.ts";
import { vectors } from "./vectors/spec.ts";

export { geometry, market, numberline, plot, vectors };

const math = defineKit({
  id: "math",
  name: "Math",
  version: "0.1.0",
  goodFor: ["graphs: curves, points, areas and guides on axes", "geometry, number lines, vectors", "any number that changes, beside a picture"],
  teaching: [
    "For supply and demand, use the market: write each schedule once as quantity in p (demand q \"100 - 10*p\"); it finds the equilibrium and, with a ceiling, the shortage. Bind its properties (demanded, supplied, shortage) to values for readouts instead of writing the formulas again.",
    "The function plot alone shades areas and Riemann rectangles, draws parametric and polar curves, traces a moving point's path, and shows scatter data and short notes.",
    "When something shifts (demand moves right), let them see it move: a lesson value in the curve through params (params:{d:{value:{\"=\":\"d\"}, min:0, max:5}}, expr \"10 + d - 0.1*x\"), set in a reveal or the next step, and the curve glides there. A dashed copy of the old formula keeps where it was.",
    "A product of the axes (revenue = price × quantity) is a box you can see: a flat dashed function at the height (expr \"p\", params:{p:{value:{\"=\":\"p\"}, min, max}}, display sliders:false) shaded to the axis from 0 to {\"=\":\"q\"} (areas: fn, side \"axis\"). For \"find the biggest\", a reach goal with the exact peak, so the window snaps there.",
    "To sort cases on two yes/no questions (2×2), name the plot's bands instead of numbering them: xCategories and yCategories with xRange and yRange [0, 2]. A toggle 0/1 places a dot at x {\"=\": \"own + 0.5\"}.",
  ],
  components: [plot, market, geometry, numberline, vectors],
});

export default math;
