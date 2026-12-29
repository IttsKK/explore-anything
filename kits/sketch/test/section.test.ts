import { describe, expect, it } from "vitest";
import { buildScene } from "../src/drawing/scene.ts";
import { expandSection, layoutSection, SAME_LEVEL } from "../src/drawing/section.ts";
import { drawing } from "../src/drawing/spec.ts";
import type { ChildShape, SectionShape } from "../src/drawing/kinds.ts";
import { numbersOf } from "../src/drawing/numbers.ts";
import { IDENTITY } from "../src/drawing/matrix.ts";

/**
 * The section draws every join between water, gates, sills and banks itself. These pin the
 * joins down for any layout an AI might write: floors stepping up or down or level, gates
 * open or shut, levels apart or equal, y up or down.
 */

const lock = (over: Partial<SectionShape> = {}, chamber = 18, open: [number, number] = [0, 0]): SectionShape => ({
  kind: "section",
  id: "lock",
  x: 0,
  y: 0,
  reaches: [
    { id: "low", w: 22, floor: 6, level: 18, bank: 26 },
    { id: "chamber", w: 46, floor: 6, level: chamber, bank: 54 },
    { id: "high", w: 28, floor: 30, level: 48, bank: 54 },
  ],
  gates: [
    { id: "g1", open: open[0], label: "Lower gate" },
    { id: "g2", open: open[1], paddle: 1, head: true, label: "Upper gate" },
  ],
  ...over,
});

type Leaf = Exclude<ChildShape, { kind: "group" }>;
/** Every shape the section expands to, groups flattened, with the gate each came from. */
function flat(s: SectionShape, up = true) {
  const out: (Leaf & { gate?: string })[] = [];
  const walk = (list: ChildShape[], gate?: string) =>
    list.forEach((c) => (c.kind === "group" ? walk(c.children as ChildShape[], c.id) : out.push({ ...(c as Leaf), ...(gate ? { gate } : {}) })));
  walk(expandSection(s, up).children as ChildShape[]);
  return out;
}
const shown = (x: { opacity?: number }) => (x.opacity ?? 1) > 0.01;
const span = (r: { x: number; w: number }) => [Math.min(r.x, r.x + r.w), Math.max(r.x, r.x + r.w)];
const heights = (r: { y: number; h: number }) => [Math.min(r.y, r.y + r.h), Math.max(r.y, r.y + r.h)];

describe("section layout: the joins", () => {
  const floors: [string, number, number][] = [
    ["steps up", 6, 30],
    ["steps down", 30, 6],
    ["level", 6, 6],
  ];
  for (const [name, a, b] of floors) {
    it(`stands each gate wholly on its sill, flush with the step, when the bed ${name}`, () => {
      const s = lock({ reaches: [{ w: 40, floor: a, level: a + 8, bank: 50 }, { w: 40, floor: b, level: b + 8, bank: 50 }], gates: [{}] });
      const L = layoutSection(s);
      const slot = L.slots[0]!;
      expect(slot.sill).toBe(Math.max(a, b));
      expect(slot.r - slot.l).toBeCloseTo(L.thick, 9);
      // The whole gate is over the higher floor: its face is the step, never straddling it.
      if (b > a) expect(slot.l).toBe(40);
      if (a > b) expect(slot.r).toBe(40);
      if (a === b) expect((slot.l + slot.r) / 2).toBe(40);
      // The bed runs along the lower floor, up the step at the gate face, and under the gate on the sill.
      const step = L.bed.findIndex(([x, h]) => x >= slot.l - 1e-9 && h === slot.sill);
      expect(step).toBeGreaterThan(0);
      expect(L.bed.some(([x, h]) => Math.abs(x - slot.l) < 1e-9 && h === slot.sill)).toBe(true);
      expect(L.bed.some(([x, h]) => Math.abs(x - slot.r) < 1e-9 && h === slot.sill)).toBe(true);
    });
  }

  it("runs each reach's water exactly from gate face to gate face, with no gap and no overlap", () => {
    const L = layoutSection(lock());
    expect(L.waters[0]!.l).toBe(L.x0);
    expect(L.waters.at(-1)!.r).toBe(L.x1);
    L.slots.forEach((slot, i) => {
      expect(L.waters[i]!.r).toBe(slot.l);
      expect(L.waters[i + 1]!.l).toBe(slot.r);
    });
  });

  it("draws the bed as one unbroken line of level runs and upright steps", () => {
    const { bed, x0, x1 } = layoutSection(lock());
    expect(bed[0]![0]).toBe(x0);
    expect(bed.at(-1)![0]).toBe(x1);
    for (let i = 1; i < bed.length; i++) {
      const [[xa, ha], [xb, hb]] = [bed[i - 1]!, bed[i]!];
      expect(xb).toBeGreaterThanOrEqual(xa);
      // Each piece is either level or upright: no slanted joins.
      expect(xa === xb || ha === hb).toBe(true);
    }
  });

  it("makes each gate stand from its sill to above both banks", () => {
    const L = layoutSection(lock());
    L.slots.forEach((slot, i) => {
      expect(slot.top).toBeGreaterThan(Math.max(L.waters[i]!.bank, L.waters[i + 1]!.bank));
    });
  });

  it("never draws water above its banks, and draws a reach below its floor as dry", () => {
    const L = layoutSection(lock({}, 99));
    expect(L.waters[1]!.level).toBe(54);
    const dry = layoutSection(lock({}, 2));
    expect(dry.waters[1]!.level).toBe(dry.waters[1]!.floor);
    expect(flat(lock({}, 2)).find((x) => x.id === "chamber")!.opacity).toBe(0);
  });

  it("keeps everything where it was for odd numbers: no NaN reaches the drawing", () => {
    const s = lock({}, NaN);
    const L = layoutSection(s);
    expect(L.waters.every((w) => [w.l, w.r, w.floor, w.level].every(Number.isFinite))).toBe(true);
  });
});

describe("section gates: shut, open and between", () => {
  const gate = (s: SectionShape, id: string) => flat(s).filter((x) => x.gate === id && x.kind === "rect");

  it("draws a shut gate solid and an open one as a dashed outline the water runs through", () => {
    const shut = gate(lock(), "g1");
    expect(shut[0]!.opacity).toBe(1);
    expect(shut[0]).not.toHaveProperty("line");
    expect(shut[1]).toMatchObject({ line: "dashed", opacity: 0 });
    const open = gate(lock({}, 18, [1, 0]), "g1");
    expect(open[0]!.opacity).toBe(0);
    expect(open[1]!.opacity).toBe(1);
    // Water fills the open gate's slot up to the shared level, so the two reaches read as one.
    const L = layoutSection(lock());
    const slotWater = flat(lock({}, 18, [1, 0])).find((x) => x.kind === "rect" && x.hue === "blue" && span(x)[0] === L.slots[0]!.l && span(x)[1] === L.slots[0]!.r);
    expect(slotWater).toBeDefined();
    expect(heights(slotWater as { y: number; h: number })).toEqual([6, 18]);
    // And one surface runs across it.
    const surfaces = flat(lock({}, 18, [1, 0])).filter((x) => x.kind === "line" && x.hue === "blue" && shown(x));
    const ends = surfaces.flatMap((l) => (l.kind === "line" ? [l.from[0], l.to[0]] : []));
    expect(ends).toContain(L.slots[0]!.l);
    expect(ends).toContain(L.slots[0]!.r);
    expect(surfaces.filter((l) => l.kind === "line" && l.from[0] === L.slots[0]!.l && l.to[0] === L.slots[0]!.r)).toHaveLength(1);
  });

  it("cross-fades a gate as it opens, the solid and the outline always summing to one", () => {
    for (const o of [0, 0.25, 0.5, 0.75, 1]) {
      const [solid, ghost] = gate(lock({}, 18, [o, 0]), "g1");
      expect((solid!.opacity ?? 1) + (ghost!.opacity ?? 1)).toBeCloseTo(1, 9);
    }
  });

  it("puts the gate's name just above it, inside the section's ends", () => {
    const L = layoutSection(lock());
    const names = flat(lock()).filter((x) => x.kind === "text" && (x.text === "Lower gate" || x.text === "Upper gate"));
    expect(names).toHaveLength(2);
    names.forEach((n, i) => {
      if (n.kind !== "text") return;
      expect(n.y).toBeGreaterThan(L.slots[i]!.top);
      expect(n.y - L.slots[i]!.top).toBeLessThan(5);
    });
  });
});

describe("section flow and head marks", () => {
  const arrows = (s: SectionShape) => flat(s).filter((x) => x.kind === "arrow") as Extract<Leaf, { kind: "arrow" }>[];
  // Every gate has its flow and marks, hidden unless they apply; the last gate's come last.
  const flow = (s: SectionShape) => arrows(s).filter((a) => a.hue === "blue").at(-1)!;
  const push = (s: SectionShape) => arrows(s).filter((a) => a.tone === "warn" && a.weight === "bold").at(-1)!;
  const gap = (s: SectionShape) => arrows(s).filter((a) => a.arrow === "both").at(-1)!;

  it("runs water through an open paddle from the high side to the low side", () => {
    const L = layoutSection(lock());
    const f = flow(lock());
    expect(shown(f)).toBe(true);
    // High side is the right here: the arrow starts at or beyond the gate's right half and ends in the chamber.
    expect(f.from[0]).toBeGreaterThan(L.slots[1]!.l);
    expect(f.to[0]).toBeLessThan(L.slots[1]!.l);
    expect(f.to[0]).toBeGreaterThan(L.waters[1]!.l);
    // Mirrored, it runs the other way.
    const flipped = lock({
      reaches: [{ w: 28, floor: 30, level: 48, bank: 54 }, { w: 46, floor: 6, level: 18, bank: 54 }],
      gates: [{ paddle: 1, head: true }],
    });
    const g = flow(flipped);
    expect(g.from[0]).toBeLessThan(layoutSection(flipped).slots[0]!.r);
    expect(g.to[0]).toBeGreaterThan(layoutSection(flipped).slots[0]!.r);
  });

  it("stops the flow and the marks once the levels meet", () => {
    const level = lock({}, 48 - SAME_LEVEL / 2);
    expect(flat(level).some((x) => x.kind === "arrow" && shown(x))).toBe(false);
    expect(flat(level).some((x) => x.kind === "line" && x.line === "dashed" && shown(x))).toBe(false);
  });

  it("shows no flow while the paddle is shut", () => {
    const s = lock();
    s.gates[1] = { ...s.gates[1]!, paddle: 0 };
    expect(arrows(s).some((a) => a.hue === "blue" && shown(a))).toBe(false);
  });

  it("pushes the gate from the deeper side, shrinking to nothing as the levels meet", () => {
    const L = layoutSection(lock());
    let last = Infinity;
    for (const lvl of [18, 24, 30, 36, 42, 46, 47.9]) {
      const p = push(lock({}, lvl));
      const len = p.from[0] - p.to[0];
      // It points left, at the gate's high-side face, from the high side.
      expect(p.to[0]).toBeGreaterThan(L.slots[1]!.r);
      expect(len).toBeGreaterThanOrEqual(0);
      expect(len).toBeLessThanOrEqual(last);
      last = len;
    }
    expect(push(lock({}, 18)).from[0] - push(lock({}, 18)).to[0]).toBeGreaterThan(5);
  });

  it("measures the gap on the low side between the two surfaces", () => {
    const g = gap(lock({}, 24));
    expect([g.from[1], g.to[1]]).toEqual([24, 48]);
    expect(g.from[0]).toBeLessThan(layoutSection(lock()).slots[1]!.l);
    expect(shown(g)).toBe(true);
  });

  it("hides every mark while head is 0, and shows them while it's 1", () => {
    const off = lock();
    off.gates[1] = { ...off.gates[1]!, head: 0 };
    expect(arrows(off).some((a) => a.tone === "warn" && shown(a))).toBe(false);
    const on = lock();
    on.gates[1] = { ...on.gates[1]!, head: 1 };
    expect(arrows(on).filter((a) => a.tone === "warn" && shown(a))).toHaveLength(2);
  });
});

describe("section in the drawing", () => {
  it("mirrors heights for a y-down frame, so the water still sits on the bed", () => {
    const up = layoutSection(lock());
    const water = flat(lock({ y: 60 }), false).find((x) => x.id === "chamber")!;
    if (water.kind !== "rect") throw new Error("chamber water should be a rect");
    expect(heights(water)).toEqual([60 - up.waters[1]!.level, 60 - up.waters[1]!.floor]);
  });

  it("names a reach inside its water when it fits, and hides the name when nothing fits", () => {
    const named = lock();
    named.reaches[0] = { ...named.reaches[0]!, label: "Lower canal" };
    const roomy = expandSection(named, true, { scale: 8, measure: (t) => t.length * 6.5 });
    const tight = expandSection(named, true, { scale: 1, measure: (t) => t.length * 6.5 });
    const name = (g: { children: ChildShape[] }) => g.children.find((c) => c.kind === "text" && c.text === "Lower canal") as Extract<ChildShape, { kind: "text" }>;
    expect(name(roomy).opacity).toBe(1);
    expect(name(roomy).y).toBeGreaterThan(6);
    expect(name(roomy).y).toBeLessThan(18);
    expect(name(tight).opacity).toBe(0);
  });

  it("builds a scene, with the reach and gate ids on their parts so focus and details reach them", () => {
    const scene = buildScene({ shapes: [lock()], m: IDENTITY, focus: new Set(["g2", "chamber"]), points: (_, p) => ({ points: p.points.map(([x, y]) => ({ x, y })), morphing: false }), measure: (t) => t.length * 6 });
    const focused = scene.items.filter((it) => it.style.focus).map((it) => it.key);
    expect(focused.some((k) => k.includes("chamber"))).toBe(true);
    expect(focused.some((k) => k.includes("g2"))).toBe(true);
  });

  it("validates: one gate between each pair of reaches, ids unique, focus can name a reach or a gate", () => {
    const ok = drawing.state.safeParse({ frame: [96, 64], yUp: true, shapes: [lock()], focus: ["chamber", "g2"] });
    expect(ok.success).toBe(true);
    const short = drawing.state.safeParse({ frame: [96, 64], yUp: true, shapes: [lock({ gates: [{}] })] });
    expect(short.success).toBe(false);
    expect(JSON.stringify(short.error?.issues)).toMatch(/3 reaches need 2 gates/);
    const twice = drawing.state.safeParse({ frame: [96, 64], yUp: true, shapes: [lock(), { kind: "circle", id: "chamber", x: 1, y: 1, r: 1 }] });
    expect(twice.success).toBe(false);
    const nested = drawing.state.safeParse({ frame: [96, 64], shapes: [{ kind: "group", children: [lock()] }] });
    expect(JSON.stringify(nested.error?.issues)).toMatch(/Sections go at the top level/);
  });

  it("makes the same parts in the same order whatever the values, so nothing ever draws in again", () => {
    const shape = (s: SectionShape) => flat(s).map((x) => `${x.kind}${x.gate ?? ""}`);
    const base = shape(lock());
    for (const lvl of [2, 18, 30, 48, 99, NaN]) for (const open of [[0, 0], [1, 0], [0, 1], [0.5, 0.5]] as [number, number][]) expect(shape(lock({}, lvl, open))).toEqual(base);
    const paddleShut = lock();
    paddleShut.gates[1] = { ...paddleShut.gates[1]!, paddle: 0, head: 0 };
    expect(shape(paddleShut)).toEqual(base);
  });

  it("glides a step's change to a reach or gate by the same path the engine marks live", () => {
    const paths = numbersOf("shapes.lock", lock()).map(([p]) => p);
    expect(paths).toContain("shapes.lock.reaches.chamber.level");
    expect(paths).toContain("shapes.lock.gates.g1.open");
  });
});
