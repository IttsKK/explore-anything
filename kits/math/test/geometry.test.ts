import { matchProperty } from "@explore/protocol";
import { describe, expect, it } from "vitest";
import { angleDeg, polygonArea } from "../src/geometry/geometry.ts";
import { measure } from "../src/geometry/measure.ts";
import { geometry } from "../src/manifest.ts";

describe("geometry helpers", () => {
  it("measures angles and areas", () => {
    expect(angleDeg({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 2 })).toBeCloseTo(90);
    expect(angleDeg({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: -1, y: 0.0001 })).toBeCloseTo(180, 1);
    expect(polygonArea([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 3 }])).toBe(6);
  });

});

describe("geometry spec", () => {
  it("publishes angles, lengths and areas for the example", () => {
    const state = geometry.state.parse({ ...geometry.example, segments: [{ from: "A", to: "B" }] });
    const v = measure(state);
    expect(v["segments.AB.length"]).toBeCloseTo(6);
    expect(v["polygons.T.area"]).toBeCloseTo(13.5);
    expect(v["angles.ACB.degrees"]).toBeGreaterThan(0);
    expect(v["angles.ACB.radians"]).toBeCloseTo((v["angles.ACB.degrees"]! * Math.PI) / 180);
  });

  it("rejects references to missing points", () => {
    const r = geometry.state.safeParse({ points: [{ id: "A", x: 0, y: 0 }], segments: [{ from: "A", to: "Z" }] });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0]!.message).toMatch(/No point "Z"/);
  });

  it("declares wildcard properties", () => {
    expect(matchProperty(geometry, "angles.ABC.degrees")).toBeDefined();
    expect(matchProperty(geometry, "angles.ABC.radians")).toBeDefined();
    expect(matchProperty(geometry, "segments.AB.length")).toBeDefined();
  });
});
