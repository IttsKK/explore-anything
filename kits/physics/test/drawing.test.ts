import { describe, expect, it } from "vitest";
import { areasFor } from "../src/world/layout.ts";
import { pathOf } from "../src/world/moment.ts";
import { resolveSetup } from "../src/world/setup.ts";
import { drawnBody, liftedOff, MIN_PX, MIN_SHEET_PX, MIN_THICK_PX } from "../src/world/size.ts";
import { world } from "../src/world/spec.ts";
import { runOf } from "./accuracy.test.ts";

const setupOf = (state: Record<string, unknown>) => resolveSetup(world.state.parse(state));

describe("how big bodies are drawn", () => {
  it("draws a body to scale when it's big enough to read", () => {
    const { bodies } = setupOf({ bodies: [{ id: "ball", size: 0.5 }] });
    expect(drawnBody(bodies[0]!, 100)).toBe(bodies[0]);
  });

  it("grows a tiny body to a readable size, keeping its shape", () => {
    const { bodies } = setupOf({ bodies: [{ id: "hammer", shape: "block", size: 0.12 }, { id: "feather", shape: "sheet", size: 0.2, x: 1 }] });
    const k = 40; // 0.12 m is under 5 px here
    const hammer = drawnBody(bodies[0]!, k);
    expect(hammer.w * k).toBeCloseTo(MIN_PX);
    expect(hammer.h * k).toBeCloseTo(MIN_PX);
    const feather = drawnBody(bodies[1]!, k);
    expect(feather.w * k).toBeCloseTo(MIN_SHEET_PX);
    expect(feather.h * k).toBeGreaterThanOrEqual(MIN_THICK_PX - 1e-9);
    // Mass and size for the physics are untouched.
    expect(bodies[0]!.w).toBe(0.12);
  });

  it("lifts a grown body resting on the ground so it sits on top, not in it", () => {
    const setup = setupOf({ bodies: [{ id: "hammer", shape: "block", size: 0.12, y: 0.06 }] });
    const b = setup.bodies[0]!;
    const look = drawnBody(b, 40);
    const at = liftedOff(setup, b, look, 0, 0.06);
    expect(at.y - look.h / 2).toBeCloseTo(0, 9);
    // High in the air, it stays exactly where it is.
    expect(liftedOff(setup, b, look, 0, 3)).toEqual({ x: 0, y: 3 });
  });

  it("lifts a grown ball off a planet along the radius", () => {
    const setup = setupOf({ attractors: [{ id: "p", radius: 6 }], bodies: [{ id: "ball", size: 0.1, x: 0, y: 6.05 }] });
    const b = setup.bodies[0]!;
    const look = drawnBody(b, 10);
    const at = liftedOff(setup, b, look, 0, 6.05);
    expect(Math.hypot(at.x, at.y)).toBeCloseTo(6 + look.h / 2, 9);
  });
});

describe("where the graph goes", () => {
  it("puts the graph beside a tall scene in a wide panel", () => {
    const a = areasFor(500, 440, true, 0.4, 8);
    expect(a.side).toBe(true);
    expect(a.graph!.l).toBeGreaterThan(a.scene.r);
  });

  it("keeps the graph under a wide scene, and hides it in a short panel", () => {
    expect(areasFor(500, 440, true, 2.5, 8).side).toBe(false);
    expect(areasFor(500, 250, true, 2.5, 8).graph).toBeUndefined();
    expect(areasFor(500, 150, true, 0.4, 8).graph).toBeUndefined();
    // A tall, narrow scene keeps its size with the graph beside it.
    expect(areasFor(500, 250, true, 0.4, 8).side).toBe(true);
    expect(areasFor(500, 440, false, 0.4, 8).graph).toBeUndefined();
  });
});

describe("paths", () => {
  it("reads the same points as the full pose does", () => {
    const run = runOf({ bodies: [{ id: "ball", vx: 2, vy: 4 }] }, 1);
    const pts = pathOf({ shown: run, mix: 1 }, "ball", 0, 1, 0.05);
    expect(pts).toHaveLength(21);
    expect(pts[0]![0]).toBeCloseTo(0, 9);
    expect(pts.at(-1)![0]).toBeCloseTo(run.at(240, 0, 0), 9);
  });
});
