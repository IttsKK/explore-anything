import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { portraitProblems, stages, sweep, type Lesson } from "./sweep.ts";

const lesson = (name: string) => JSON.parse(readFileSync(new URL(`../examples/${name}.json`, import.meta.url), "utf8")) as Lesson;

describe("portrait-blur: a usable portrait at every aperture", () => {
  const ex = lesson("portrait-blur");
  const [stage] = stages(ex);
  const shots = sweep(stage!, ex.steps[0]!.controls ?? []);
  const at = (name: string) => shots.find((s) => s.at === `photo ${name}`)!.facts;

  it("runs the lens from f/16 to f/1.4, starting at f/8", () => {
    expect(at("default")["dof.depth"]).toBeGreaterThan(0.3);
    expect(at("D=min")["dof.depth"]).toBeGreaterThan(at("default")["dof.depth"] as number);
    expect(at("D=max")["dof.depth"]).toBeLessThan(0.1);
  });

  it("stays exposed, framed and with the background in view at the default and both ends", () => {
    expect(portraitProblems(shots)).toEqual([]);
    for (const s of shots) expect(Math.abs(s.facts.exposure as number), s.at).toBeLessThanOrEqual(0.05);
  });

  it("keeps Anna sharp at every aperture and the trees in the picture", () => {
    for (const s of shots) {
      expect(s.facts["subjects.anna.sharp"], s.at).toBe(true);
      expect(s.facts["subjects.tree.inFrame"], s.at).toBe(true);
    }
  });

  it("sets a goal that f/8 misses and a wide aperture reaches", () => {
    expect(at("default")["subjects.tree.blur"]).toBeLessThan(2.3);
    expect(at("D=max")["subjects.tree.blur"]).toBeGreaterThan(2.3);
  });
});

describe("blur lessons keep the picture usable while the aperture moves", () => {
  it("background-blur compensates the shutter, so f/1.4 and f/16 expose alike", () => {
    const ex = lesson("background-blur");
    const stage = stages(ex)[1]!;
    const exposure = sweep(stage, ["a"]).map((s) => s.facts.exposure as number);
    for (const E of exposure) expect(Math.abs(E)).toBeLessThanOrEqual(1);
  });

  it("flags the failures a fixed shutter and a tight crop cause", () => {
    const bad: Lesson = JSON.parse(JSON.stringify(lesson("portrait-blur")));
    const step = bad.steps[0]! as { changes: { do: string; items?: { state: { camera: Record<string, unknown>; subjects: { distance: unknown }[] } }[] }[] };
    const photo = step.changes.find((c) => c.do === "add")!.items![0]!.state;
    photo.camera = { ...photo.camera, shutter: 0.002, focal: 135, focus: 1.5 };
    photo.subjects[0]!.distance = 1.5;
    const problems = portraitProblems(sweep(stages(bad)[0]!, ["D"])).join("\n");
    expect(problems).toMatch(/D=max: exposure \+\d/);
    expect(problems).toMatch(/D=min: exposure -\d/);
    expect(problems).toMatch(/head is cut off/);
  });
});
