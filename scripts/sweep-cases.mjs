// Awkward-but-realistic states for the visual sweep (scripts/sweep.mjs). Each one
// is something an AI or a learner could plausibly produce; all of them must look clean.

const sd = (d, s = 0) => ({
  functions: [
    { expr: "10 + d - x", label: "Demand", tone: "accent" },
    { expr: "2 + s + x", label: "Supply" },
  ],
  params: { d: { value: d, min: -3, max: 3, step: 0.1, label: "Demand shift" }, s: { value: s, min: -3, max: 3, step: 0.1, label: "Supply shift" } },
  xRange: [0, 10],
  yRange: [0, 12],
});

export const cases = [
  // Plot
  { name: "plot-demand-low", kind: "math.plot", state: sd(-3, 3) },
  { name: "plot-tangent", kind: "math.plot", state: { functions: [{ expr: "x^2", label: "y = x²" }], points: [{ id: "P", x: 1.5, on: 0, draggable: true }], tangents: [{ at: "P" }], xRange: [-3, 3], yRange: [-1, 6] } },
  { name: "plot-tangent-edge", kind: "math.plot", state: { functions: [{ expr: "x^2", label: "y = x²" }], points: [{ id: "P", x: 2.3, on: 0, draggable: true }], tangents: [{ at: "P" }], xRange: [-3, 3], yRange: [-1, 6] } },
  { name: "plot-asymptote", kind: "math.plot", state: { functions: [{ expr: "1/x", label: "y = 1/x", tone: "accent" }], guides: [{ x: 0, label: "asymptote" }, { y: 0 }], xRange: [-4, 4], yRange: [-4, 4] } },
  { name: "plot-three-curves", kind: "math.plot", state: { functions: [{ expr: "sin(x)", label: "sin x" }, { expr: "cos(x)", label: "cos x", tone: "accent" }, { expr: "sin(x) + cos(x)", label: "sum", tone: "muted" }], xRange: [0, 6.3], yRange: [-1.6, 1.6] } },
  { name: "plot-params", kind: "math.plot", state: { functions: [{ expr: "a*sin(b*x)", label: "y = a sin(bx)", tone: "accent" }], params: { a: { value: 2, min: 0, max: 3, step: 0.1, label: "Amplitude" }, b: { value: 1, min: 0.5, max: 3, step: 0.1, label: "Frequency" }, c: { value: 0, min: -2, max: 2, step: 0.5, label: "c" } }, xRange: [-6.3, 6.3], yRange: [-3.2, 3.2] } },
  { name: "plot-exp-steep", kind: "math.plot", state: { functions: [{ expr: "2^x", label: "y = 2ˣ" }, { expr: "x", label: "y = x", tone: "muted" }], points: [{ id: "A", label: "(3, 8)", x: 3, on: 0 }], xRange: [-2, 4], yRange: [-1, 10] } },
  // Geometry
  { name: "geo-edges", kind: "math.geometry", state: { points: [{ id: "A", x: -5, y: -4 }, { id: "B", x: 5, y: -4 }, { id: "C", x: 5, y: 4 }], segments: [{ from: "A", to: "B", showLength: true }, { from: "B", to: "C", showLength: true }, { from: "C", to: "A", showLength: true }], angles: [{ from: "B", at: "A", to: "C", showValue: true }, { from: "A", at: "B", to: "C", showValue: true }], polygons: [{ id: "t", points: ["A", "B", "C"], showArea: true, shade: true }] } },
  { name: "geo-thin", kind: "math.geometry", state: { points: [{ id: "A", x: -3, y: 0 }, { id: "B", x: 3, y: 0 }, { id: "C", x: 0, y: 0.4 }], segments: [{ from: "A", to: "B" }, { from: "B", to: "C" }, { from: "C", to: "A" }], angles: [{ from: "B", at: "A", to: "C", showValue: true }, { from: "A", at: "C", to: "B", showValue: true }] } },
  { name: "geo-circle", kind: "math.geometry", state: { points: [{ id: "O", x: 0, y: 0 }, { id: "P", x: 2.4, y: 1.8 }], segments: [{ from: "O", to: "P", showLength: true }], circles: [{ center: "O", through: "P" }] } },
  { name: "geo-quad", kind: "math.geometry", display: { axes: true, axisNumbers: true }, state: { points: [{ id: "A", x: -2, y: -1 }, { id: "B", x: 2, y: -1.5 }, { id: "C", x: 3, y: 2 }, { id: "D", x: -1, y: 2.5 }], polygons: [{ id: "q", points: ["A", "B", "C", "D"], showArea: true, shade: true }], angles: [{ from: "B", at: "A", to: "D", showValue: true }, { from: "C", at: "B", to: "A", showValue: true }, { from: "D", at: "C", to: "B", showValue: true }, { from: "A", at: "D", to: "C", showValue: true }] } },
  // Number line
  { name: "nl-crowded", kind: "math.numberline", state: { range: [0, 1], step: 0.1, markers: [{ id: "a", value: 0.25, label: "¼", draggable: true }, { id: "b", value: 0.3, label: "0.3" }, { id: "c", value: 0.333, label: "⅓" }] } },
  { name: "nl-negative-jumps", kind: "math.numberline", state: { range: [-10, 10], step: 1, markers: [{ id: "s", value: 6, label: "start" }, { id: "e", value: -4, label: "6 − 10" }], jumps: [{ from: 6, by: -10, label: "−10" }] } },
  { name: "nl-interval-edges", kind: "math.numberline", state: { range: [-5, 5], step: 1, intervals: [{ from: -5, to: 2, includeFrom: true, includeTo: false }], markers: [{ id: "x", value: 5, label: "x > 2 is false here" }] } },
  // Vectors
  { name: "vec-edges", kind: "math.vectors", display: { components: true }, state: { vectors: [{ id: "a", x: 5, y: 4, label: "a" }, { id: "b", x: -5, y: -4, label: "b", tone: "accent" }, { id: "c", x: 4.5, y: -3.5, label: "c", tone: "muted" }] } },
  { name: "vec-sum-three", kind: "math.vectors", display: { components: true }, state: { vectors: [{ id: "u", x: 2, y: 1, label: "u" }, { id: "v", x: 1, y: 2, label: "v", tone: "accent" }, { id: "w", x: -2, y: 1, label: "w", tone: "muted" }], showSum: true } },
  { name: "vec-matrix-shear", kind: "math.vectors", display: { axisNumbers: true }, state: { vectors: [{ id: "x", x: 1, y: 1, label: "x" }], matrix: { a: 1, b: 1.5, c: 0, d: 1, draggable: true }, xRange: [-4, 4], yRange: [-3, 3] } },
  { name: "vec-tail", kind: "math.vectors", state: { vectors: [{ id: "f", x: 2, y: 0, from: [-3, 2], label: "F" }, { id: "g", x: 0, y: -3, from: [3, 3], label: "G", tone: "accent" }] } },
];
