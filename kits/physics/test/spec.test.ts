import { describe, expect, it } from "vitest";
import { world } from "../src/world/spec.ts";

/** The messages a state gets, joined, or "" when it's valid. */
const problems = (state: Record<string, unknown>) => {
  const r = world.state.safeParse(state);
  return r.success ? "" : r.error.issues.map((i) => i.message).join(" | ");
};

describe("validation says what to do", () => {
  it("names the real surfaces for an unknown 'on'", () => {
    expect(problems({ surfaces: [{ id: "ramp", from: [0, 0], to: [2, 1] }], bodies: [{ id: "box", on: "slope" }] })).toContain("No surface 'slope'; surfaces are 'ramp'");
  });

  it("catches a body starting inside a surface, and says how far to move it", () => {
    const msg = problems({ surfaces: [{ id: "ramp", from: [0, 0], to: [2, 0] }], bodies: [{ id: "ball", x: 1, y: 0.05 }] });
    expect(msg).toMatch(/'ball' starts inside 'ramp'; move it 0\.1 m clear, or use on: 'ramp'/);
  });

  it("catches a body below the ground", () => {
    expect(problems({ bodies: [{ id: "ball", y: 0 }] })).toContain("'ball' starts 0.15 m below the ground; raise y to at least 0.15");
  });

  it("catches bodies on top of each other", () => {
    expect(problems({ bodies: [{ id: "a", y: 1 }, { id: "b", y: 1.1 }] })).toContain("'b' starts inside 'a'");
  });

  it("refuses bodies too close to tell apart at the scene's scale, and says how far apart to put them", () => {
    const drop = (x: number) => ({ view: { x: [-2, 2], y: [-1, 52] }, bodies: [{ id: "light", size: 0.4, x: -x, y: 50 }, { id: "heavy", size: 0.4, x, y: 50 }] });
    expect(problems(drop(0.8))).toMatch(/'light' and 'heavy' start 1\.2 m apart in a scene about 53 m across.*at least 4\.64 m apart \(e\.g\. x: -2\.32 and 2\.32\)/);
    expect(problems(drop(2.32))).toBe("");
    // A short drop has room: the falling lesson's hammer and feather, 0.7 m apart from 2 m.
    expect(problems({ bodies: [{ id: "hammer", shape: "block", size: 0.12, x: 0, y: 2.06 }, { id: "feather", shape: "sheet", size: 0.2, x: 0.7, y: 2.06 }] })).toBe("");
    // Touching on purpose is drawn touching.
    expect(problems({ bodies: [{ id: "a", shape: "block", size: 0.4, y: 0.2 }, { id: "b", shape: "block", size: 0.4, y: 0.6 }] })).toBe("");
  });

  it("refuses gravity with attractors", () => {
    expect(problems({ gravity: 9.8, attractors: [{ id: "p" }], bodies: [{ id: "b", y: 8 }] })).toContain("Leave gravity out with attractors");
  });

  it("checks graph measures and ghost ids", () => {
    expect(problems({ bodies: [{ id: "ball", y: 1 }], graph: { plot: [{ of: "ball.velocity" }] } })).toContain("a body's measures are x, y, vx, vy, speed, ke, height");
    expect(problems({ bodies: [{ id: "ball", y: 1 }], graph: { plot: [{ of: "rock.y" }] } })).toContain("bodies are 'ball'");
    expect(problems({ bodies: [{ id: "ball", y: 1 }], ghost: { bodies: { rock: { mass: 2 } } } })).toContain("bodies are 'ball'");
  });

  it("wants a surface's other end, one way", () => {
    expect(problems({ surfaces: [{ id: "s", from: [0, 0] }], bodies: [{ id: "b" }] })).toContain("needs 'to'");
    expect(problems({ surfaces: [{ id: "s", from: [0, 0], to: [1, 1], angle: 30, length: 2 }], bodies: [{ id: "b", x: 3 }] })).toContain("not both");
  });

  it("keeps sliding friction at or under starting friction", () => {
    expect(problems({ surfaces: [{ id: "s", from: [0, 0], to: [1, 0], friction: 0.3, sliding: 0.5 }], bodies: [{ id: "b", x: 3 }] })).toContain("can't be more than 'friction'");
  });

  it("accepts three fields for a good scene, and null to take a ghost away", () => {
    expect(problems({ time: 0, air: 1, bodies: [{ id: "ball", y: 2 }] })).toBe("");
    expect(problems({ bodies: [{ id: "ball", y: 2 }], ghost: null, graph: null, view: null })).toBe("");
  });
});
