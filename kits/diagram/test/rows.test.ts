import { describe, expect, it } from "vitest";
import { layoutScene, type GroupInput } from "../src/scene/layout.ts";
import { sceneModel } from "../src/scene/model.ts";
import { scene as sceneSpec } from "../src/scene/spec.ts";

const group = (over: Partial<GroupInput>): GroupInput => ({ id: "g", count: 10, layout: "steps", names: "none", labelled: false, arcs: false, notesAbove: 0, notesBelow: 0, ...over });

describe("named rows and staircase fills", () => {
  it("names each row of a staircase, left of its first item, inside the panel", () => {
    const g = layoutScene([group({ rowNames: true })], 400, 300).groups[0]!;
    expect(g.rows).toHaveLength(4);
    const firstOfRow = (y: number) => Math.min(...g.items.filter((p) => Math.abs(p.y - y) < 0.5).map((p) => p.x));
    for (const r of g.rows) {
      expect(r.x).toBeLessThan(firstOfRow(r.y));
      expect(r.x).toBeGreaterThan(0);
    }
    expect(layoutScene([group({})], 400, 300).groups[0]!.rows).toHaveLength(0);
  });

  it("fills a grid as two equal staircases: new handshakes solid, repeats hollow", () => {
    const state = sceneSpec.state.parse({ groups: [{ id: "hands", count: 12, layout: "grid", columns: 3, shape: "square", filled: "staircase" }] });
    const model = sceneModel(state, sceneSpec.display.parse({}));
    expect(model.items.map((i) => (i.solid ? 1 : 0)).join("")).toBe("111011001000");
    expect(model.values["groups.hands.filled"]).toBe(6);
    // n rows of n + 1: 1 + 2 + … + n, the other half hollow.
    const gauss = sceneModel(sceneSpec.state.parse({ groups: [{ id: "g", count: 20, layout: "grid", columns: 5, filled: "staircase" }] }), sceneSpec.display.parse({}));
    expect(gauss.values["groups.g.filled"]).toBe(10);
  });
});
