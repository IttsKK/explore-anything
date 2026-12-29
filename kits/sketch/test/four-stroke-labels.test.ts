import { buildStage, createWorkspace, modelOf, Registry, resolveLive, writeStep } from "@explore/engine";
import { StepInput } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { builtInKits } from "../../../server/src/kits.ts";
import { fitFrame } from "../src/drawing/fit.ts";
import type { ShapeIn } from "../src/drawing/kinds.ts";
import { placeAll, type LabelSpot } from "../src/drawing/labels.ts";
import { buildScene } from "../src/drawing/scene.ts";
import { fadingKeys, movingKeys } from "../src/drawing/view.ts";
import lesson from "../examples/four-stroke.json";

/**
 * The four-stroke engine's labels must hold still as the crank turns: the spark's flash
 * (it fades in around 362°) is an effect, not a part, so the Piston label sitting under
 * the plug must not hop or hide when it fires, whichever way the crank is dragged.
 */
const registry = new Registry(builtInKits);
let workspace = createWorkspace(lesson.title, lesson.plan);
for (const [i, step] of lesson.steps.entries()) workspace = writeStep(workspace, workspace.plan[i]!.id, StepInput.parse(step), registry).workspace;
const stage = buildStage(workspace, workspace.plan[0]!.id, registry);
const model = modelOf(stage);
const item = stage.items.find((it) => it.id === "engine")!;
const raw = (item.state as { shapes: ShapeIn[] }).shapes;

/** Fields that follow a lesson value, as the view's ctx.isLive sees them. */
const isLive = (path: string) => path in (item.live ?? {});
const measure = (text: string, size: number) => text.length * size * 0.58;

/** One frame: the drawing at this crank angle in a w × h board, labels placed as the view does. */
function frame(deg: number, w: number, h: number, previous: Map<string, number>, withFading = true): Map<string, LabelSpot> {
  const shapes = (resolveLive(item, model.evaluate({ deg }), model) as { shapes: ShapeIn[] }).shapes;
  const fit = fitFrame([100, 80], w, h, false, 22);
  const scene = buildScene({ shapes, m: fit.m, focus: new Set(), points: (_, p) => ({ points: p.points.map(([x, y]) => ({ x, y })), morphing: false }), measure });
  const fading = withFading ? fadingKeys(raw, isLive) : new Set<string>();
  const out = placeAll(scene, { l: 2, t: 2, r: w - 2, b: h - 24 }, measure, previous, movingKeys(raw, isLive), fading);
  for (const [key, p] of out) previous.set(key, p.spot);
  return out;
}

/** Sweeps the crank through the spark and back, a frame per half degree; returns the Piston label's spot and shown-ness each frame. */
function sweep(w: number, h: number, withFading = true) {
  const previous = new Map<string, number>();
  const degs: number[] = [];
  for (let d = 330; d <= 400; d += 0.5) degs.push(d);
  const path = [...degs, ...degs.slice().reverse()];
  return path.map((deg) => {
    const p = frame(deg, w, h, previous, withFading).get("shapes.piston")!;
    return { deg, spot: p.spot, hidden: p.hidden };
  });
}

describe("four-stroke labels", () => {
  it("counts the spark's flash as an effect that fades, and the words and the engine as fixed", () => {
    const fading = fadingKeys(raw, isLive);
    expect(fading.has("shapes.flash")).toBe(true);
    expect(fading.has("shapes.sparkDot")).toBe(true);
    // Words never become something a label may cover, even when they fade.
    expect(fading.has("shapes.inName")).toBe(false);
    expect(fading.has("shapes.piston")).toBe(false);
  });

  for (const [w, h] of [[960, 720], [640, 520], [380, 320]] as const) {
    it(`keeps the Piston label still and shown through the spark, both ways, at ${w}×${h}`, () => {
      const frames = sweep(w, h);
      expect(frames.filter((f) => f.hidden)).toEqual([]);
      expect(new Set(frames.map((f) => f.spot)).size).toBe(1);
    });
  }

  it("hops without the rule: the flash would push the Piston label at some size", () => {
    const hops = ([[960, 720], [640, 520], [380, 320]] as const).map(([w, h]) => sweep(w, h, false)).filter((f) => f.some((x) => x.hidden) || new Set(f.map((x) => x.spot)).size > 1);
    expect(hops.length).toBeGreaterThan(0);
  });

  it("lets a fading glow pass under a label, but moves the label off a fading arrow", () => {
    // A label in a box; something fades in right where it sits.
    const box: ShapeIn = { kind: "rect", id: "box", x: 40, y: 40, w: 20, h: 10, label: "Box" };
    const glow: ShapeIn = { kind: "circle", id: "fx", x: 50, y: 45, r: 3, line: "none", opacity: 1 };
    const arrow: ShapeIn = { kind: "arrow", id: "fx", from: [30, 45], to: [70, 45], opacity: 1 };
    const fx = new Set(["shapes.fx"]);
    const spotOf = (extra: ShapeIn | undefined, previous: Map<string, number>) => {
      const shapes = extra ? [box, extra] : [box];
      const scene = buildScene({ shapes, m: [4, 0, 0, 4, 0, 0], focus: new Set(), points: () => ({ points: [], morphing: false }), measure });
      return placeAll(scene, { l: 0, t: 0, r: 400, b: 400 }, measure, previous, new Set(), fx).get("shapes.box")!;
    };
    const start = spotOf(undefined, new Map());
    const kept = new Map([["shapes.box", start.spot]]);
    const withGlow = spotOf(glow, kept);
    expect(withGlow.spot).toBe(start.spot);
    expect(withGlow.hidden).toBe(false);
    expect(spotOf(arrow, kept).spot).not.toBe(start.spot);
  });
});
