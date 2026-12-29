import { buildStage, createWorkspace, goalMet, modelOf, Registry, resolveLive, writeStep } from "@explore/engine";
import { StepInput } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { builtInKits } from "../../../server/src/kits.ts";
import type { ChildShape, SectionShape } from "../src/drawing/kinds.ts";
import { expandSection, layoutSection } from "../src/drawing/section.ts";
import lesson from "../examples/canal-lock.json";

/**
 * The canal-lock example must stay physically true in every state the learner can reach:
 * water never stands above what holds it, a gate only opens between equal levels, the
 * chamber only fills while its paddles are open, and the boat floats on the water it is
 * in and never passes a shut gate. The lock is a sketch `section`, so its joins (gates on
 * sills, water to gate faces) are the kit's (test/section.test.ts); this checks the lesson's use of it.
 */
const LOW = 18; // lower canal surface
const HIGH = 48; // upper canal surface
const HALF = 9; // half the hull's length: the boat handle sits at its middle
const FULL = 8; // minutes of open paddles that fill the chamber
const SAME = 0.3; // levels within this (4 cm, shown as a 0.0 m gap) count as equal

const registry = new Registry(builtInKits);
let workspace = createWorkspace(lesson.title, lesson.plan);
const warnings: string[] = [];
for (const [i, step] of lesson.steps.entries()) {
  const res = writeStep(workspace, workspace.plan[i]!.id, StepInput.parse(step), registry);
  workspace = res.workspace;
  warnings.push(...res.warnings.map(String));
}

// Building a stage replays every change before it, so build each step's once and only evaluate per state.
const stages = workspace.plan.map((p) => {
  const stage = buildStage(workspace, p.id, registry);
  return { stage, model: modelOf(stage), lock: stage.items.find((it) => it.id === "lock")! };
});

interface Handle {
  id: string;
  kind: "handle";
  x: number;
  y: number;
  children: { id: string; kind: string; points?: [number, number][] }[];
}
type Leaf = Exclude<ChildShape, { kind: "group" }>;

/** One step's picture and values at the given inputs, with every live field resolved. */
function at(step: number, inputs: Record<string, number> = {}) {
  const { stage, model, lock } = stages[step]!;
  const scope = model.evaluate(inputs);
  const state = resolveLive(lock, scope, model) as { frame: [number, number]; shapes: (SectionShape | Handle)[] };
  const canal = state.shapes.find((s): s is SectionShape => s.kind === "section")!;
  const boat = state.shapes.find((s): s is Handle => s.kind === "handle")!;
  const layout = layoutSection(canal);
  // What's drawn, flattened, each with the gate it belongs to.
  const drawn: (Leaf & { gate?: string })[] = [];
  const walk = (list: ChildShape[], gate?: string) => list.forEach((c) => (c.kind === "group" ? walk(c.children as ChildShape[], c.id) : drawn.push({ ...(c as Leaf), ...(gate ? { gate } : {}) })));
  walk(expandSection(canal, true).children as ChildShape[]);
  const v = (name: string) => {
    const x = scope[name];
    if (typeof x !== "number") throw new Error(`canal-lock has no value "${name}"`);
    return x;
  };
  const gate = (id: string) => canal.gates.find((g) => g.id === id)!;
  const slot = (id: string) => layout.slots[canal.gates.findIndex((g) => g.id === id)]!;
  const shown = (x: { opacity?: number }) => (x.opacity ?? 1) >= 0.5;
  return { scope, model, v, canal, boat, layout, drawn, gate, slot, shown, stage, frame: state.frame };
}

const controlsOf = (step: number) => workspace.steps[workspace.plan[step]!.id]!.controls;

/**
 * Every state a learner can reach: in each step, the boat dragged anywhere its range allows
 * (the window clamps drags to it) and the step's controls anywhere theirs allow.
 */
function* reachable() {
  for (let step = 0; step < lesson.steps.length; step++) {
    const { stage } = stages[step]!;
    const boat = stage.values.bx!;
    const span = boat.max - boat.min;
    const bxs = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map((f) => boat.min + f * span);
    const ts = controlsOf(step).includes("t") ? [0, 0.5, 1, 2, 3, 4, 5, 6, 7, 7.5, 7.99, FULL] : [stage.values.t!.value];
    for (const bx of bxs) for (const t of ts) yield { step, inputs: { bx, t } };
  }
}
const states = [...reachable()].map((s) => ({ ...s, ...at(s.step, s.inputs) }));

describe("canal-lock example", () => {
  it("writes cleanly", () => {
    expect(warnings).toEqual([]);
  });

  it("is a kit section, so no join is placed by hand", () => {
    const { canal, layout } = at(0);
    expect(canal.reaches.map((r) => r.id)).toEqual(["lowerCanal", "chamber", "upperCanal"]);
    expect(canal.gates.map((g) => g.id)).toEqual(["lowerGate", "upperGate"]);
    // The upper canal's bed is higher: its sill carries the upper gate, and the lower gate stands on the chamber floor.
    expect(layout.slots[1]!.sill).toBe(canal.reaches[2]!.floor);
    expect(layout.slots[0]!.sill).toBe(canal.reaches[1]!.floor);
    // Gates and chamber walls stand above the highest water, so nothing can draw over them.
    for (const slot of layout.slots) expect(slot.top).toBeGreaterThan(HIGH + 2);
    expect(layout.waters[1]!.bank).toBeGreaterThan(HIGH + 2);
    expect(layout.waters[0]!.level).toBe(LOW);
    expect(layout.waters[2]!.level).toBe(HIGH);
  });

  it("keeps the chamber's water inside its gates in every reachable state", () => {
    for (const { inputs, layout, v } of states) {
      const water = layout.waters[1]!.level;
      expect(water).toBeCloseTo(v("lvl"), 9);
      expect(water).toBeGreaterThanOrEqual(LOW);
      expect(water).toBeLessThanOrEqual(HIGH);
      for (const slot of layout.slots) expect(water).toBeLessThan(slot.top);
      // Water only comes in through open paddles: shut, the chamber sits at the lower level.
      if (inputs.t === 0) expect(water).toBe(LOW);
    }
  });

  it("fills only while the paddles are open, fastest while the gap is biggest", () => {
    const level = (t: number) => at(1, { t }).v("lvl");
    let last = level(0);
    let lastRise = Infinity;
    for (let t = 0.5; t <= FULL; t += 0.5) {
      const rise = level(t) - last;
      expect(rise).toBeGreaterThan(0);
      // Flow through a sluice slows as the head across it falls, so each half-minute adds less.
      expect(rise).toBeLessThan(lastRise);
      [last, lastRise] = [level(t), rise];
    }
    expect(level(FULL)).toBe(HIGH);
    // Water shows running through the upper gate exactly while it's moving.
    for (const { v, drawn, shown } of states) {
      const flowing = v("t") > 0 && v("lvl") <= HIGH - SAME;
      const flow = drawn.filter((x) => x.kind === "arrow" && x.hue === "blue" && shown(x));
      expect(flow.length > 0).toBe(flowing);
    }
  });

  it("opens a gate only between equal levels, and draws it open exactly then", () => {
    for (const { v, drawn, shown } of states) {
      if (v("lowOpen")) expect(Math.abs(v("lvl") - LOW)).toBeLessThan(SAME);
      if (v("upOpen")) expect(Math.abs(v("lvl") - HIGH)).toBeLessThan(SAME);
      // Shut means a gap the readout can show: never "0.0 m" beside a shut gate.
      if (!v("upOpen")) expect(Math.round(v("gap") * 10)).toBeGreaterThan(0);
      // A shut gate is drawn solid; an open one only as its dashed outline, which can't read as a wall.
      for (const [id, open] of [["lowerGate", v("lowOpen")], ["upperGate", v("upOpen")]] as const) {
        const [solid, outline] = drawn.filter((x) => x.gate === id && x.kind === "rect");
        expect(shown(solid!)).toBe(!open);
        expect(shown(outline!)).toBe(Boolean(open));
      }
    }
  });

  it("shows the push on the upper gate shrinking to nothing as the levels meet", () => {
    const push = (t: number) => {
      const s = at(1, { t });
      // The upper gate's push: every gate has one, hidden unless its marks are on; the upper gate's comes last.
      const p = s.drawn.filter((x) => x.kind === "arrow" && x.tone === "warn" && x.weight === "bold").at(-1)!;
      if (p.kind !== "arrow") throw new Error("no push arrow");
      return { len: p.from[0] - p.to[0], shown: s.shown(p) };
    };
    // It points from the upper canal into the gate, the way that pins it shut.
    expect(push(0).len).toBeGreaterThan(5);
    expect(push(0).shown).toBe(true);
    let last = push(0).len;
    for (let t = 0.5; t <= FULL; t += 0.5) {
      const { len } = push(t);
      expect(len).toBeLessThanOrEqual(last);
      expect(len).toBeGreaterThanOrEqual(0);
      last = len;
    }
    expect(push(FULL).shown).toBe(false);
  });

  it("floats the boat on the water it is in, and never through a shut gate", () => {
    for (const { boat, v, layout, slot } of states) {
      const [x0, x1] = [boat.x - HALF, boat.x + HALF];
      const hull = boat.children.find((c) => c.id === "hull")!.points!;
      expect([Math.min(...hull.map((p) => p[0])), Math.max(...hull.map((p) => p[0]))]).toEqual([-HALF, HALF]);
      // The reach under the boat's middle: its water is what it floats on.
      const reach = layout.waters.findIndex((w) => boat.x >= w.l - 1e-9 && boat.x <= w.r + 1e-9);
      const inSlot = reach < 0;
      const surface = inSlot ? (boat.x < layout.slots[1]!.l ? layout.waters[0]!.level : layout.waters[2]!.level) : layout.waters[reach]!.level;
      expect(boat.y).toBeCloseTo(inSlot ? surface : v("wl"), 9);
      expect(boat.y).toBeCloseTo(surface, 9);
      // The hull sits in the water: its keel is below the surface and above the bed under it.
      const keel = boat.y + Math.min(...hull.map((p) => p[1]));
      expect(keel).toBeLessThan(surface);
      const bed = Math.max(...layout.bed.filter(([x]) => x >= x0 && x <= x1).map(([, h]) => h), layout.waters[Math.max(0, reach)]!.floor);
      expect(keel).toBeGreaterThan(bed);
      // A shut gate is a wall the hull can't overlap, and the hull stays in the picture.
      for (const [gate, open] of [["lowerGate", v("lowOpen")], ["upperGate", v("upOpen")]] as const) {
        const g = slot(gate);
        if (!open) expect(x1 <= g.l || x0 >= g.r).toBe(true);
      }
      expect(x0).toBeGreaterThanOrEqual(layout.x0);
      expect(x1).toBeLessThanOrEqual(layout.x1);
    }
  });

  it("fits the picture: the section fills the frame's width, with room above the gates for their names", () => {
    const { layout, frame } = at(0);
    expect(layout.x0).toBe(0);
    expect(layout.x1).toBe(frame[0]);
    for (const slot of layout.slots) expect(frame[1] - slot.top).toBeGreaterThanOrEqual(6);
  });

  it("asks the learner only for actions, never for drawing numbers", () => {
    for (let step = 0; step < lesson.steps.length; step++) {
      const { stage } = stages[step]!;
      for (const name of controlsOf(step)) {
        const def = stage.values[name]!;
        // Each control is something the lock-keeper does, in real units.
        expect(def.format, `${name} in step ${step + 1}`).toMatch(/min|m$/);
      }
      expect(controlsOf(step)).not.toContain("bx");
      expect(controlsOf(step)).not.toContain("lvl");
    }
    // The boat moves by dragging it; the water level is never set directly, only by the paddles.
    expect(controlsOf(1)).toEqual(["t"]);
    expect("lvl" in stages[1]!.stage.values).toBe(false);
  });

  it("runs the lock in the right order, step by step", () => {
    // 1. In through the open lower gate, upper gate shut, chamber at the lower level.
    const one = at(0);
    expect([one.v("lvl"), one.v("lowOpen"), one.v("upOpen")]).toEqual([LOW, 1, 0]);
    expect(one.boat.y).toBe(LOW);
    expect(one.boat.x + HALF).toBeLessThan(one.slot("lowerGate").l);
    // 2. Lower gate shut behind the boat before the paddles open; the upper gate opens itself only at the top.
    const two = at(1);
    expect([two.v("lvl"), two.v("lowOpen"), two.v("upOpen"), two.v("t")]).toEqual([LOW, 0, 0, 0]);
    expect(two.gate("upperGate").head).toBe(1);
    for (const t of [1, 3, 5, 7]) {
      const s = at(1, { t });
      expect(s.boat.y).toBeCloseTo(s.v("lvl"), 9);
      expect(s.v("upOpen")).toBe(0);
      expect(s.gate("upperGate").paddle).toBe(1);
    }
    const full = at(1, { t: FULL });
    expect(full.v("upOpen")).toBe(1);
    expect(full.boat.y).toBe(HIGH);
    // 3. Out onto the upper canal at the upper level, lower gate still shut.
    const three = at(2);
    expect([three.v("lvl"), three.v("lowOpen"), three.v("upOpen")]).toEqual([HIGH, 0, 1]);
    for (const bx of [45, 60, 80, 87]) expect(at(2, { bx }).boat.y).toBe(HIGH);
  });

  it("meets each goal only by valid operation", () => {
    const goal = (step: number, inputs: Record<string, number>) => {
      const id = workspace.plan[step]!.id;
      const task = workspace.steps[id]!.task;
      if (task?.type !== "goal") throw new Error(`step ${step + 1} has no goal`);
      const { scope, model } = at(step, inputs);
      return goalMet(task, scope, model, () => undefined).met;
    };
    expect(goal(0, { bx: 11 })).toBe(false);
    expect(goal(0, { bx: 25 })).toBe(false); // straddling the lower gate
    expect(goal(0, { bx: 33 })).toBe(true);
    // Partly filled doesn't count: the gate can't open until the levels match.
    for (const t of [0, 2, 6, 7]) expect(goal(1, { t })).toBe(false);
    expect(goal(1, { t: 7.5 })).toBe(true);
    expect(goal(1, { t: FULL })).toBe(true);
    expect(goal(2, { bx: 45 })).toBe(false);
    expect(goal(2, { bx: 75 })).toBe(false); // straddling the upper gate
    expect(goal(2, { bx: 80 })).toBe(true);
  });

  it("has no quiz whose answer the picture already shows", () => {
    for (const step of lesson.steps) expect(["predict", "choice"]).not.toContain(step.task?.type);
  });

  it("shows the level-gap marks only while the gap is the subject", () => {
    const marks = (s: ReturnType<typeof at>) => s.drawn.filter((x) => (x.kind === "line" || x.kind === "arrow") && (x.tone === "warn" || x.line === "dashed") && s.shown(x));
    expect(marks(at(0))).toEqual([]);
    expect(marks(at(1)).length).toBeGreaterThanOrEqual(3);
    expect(marks(at(1, { t: 4 })).length).toBeGreaterThanOrEqual(2);
    expect(marks(at(2))).toEqual([]);
  });
});
