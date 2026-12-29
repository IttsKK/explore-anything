import { buildStage, createWorkspace, Registry, writeStep } from "@explore/engine";
import math from "@explore/kit-math";
import type { StepDraft } from "@explore/protocol";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import diagram from "../src/manifest.ts";

/** Example lessons that use a diagram scene, written exactly as an AI sends them, with both kits installed. */
const registry = new Registry([math, diagram]);
const example = (name: string) => JSON.parse(readFileSync(new URL(`../../../docs/examples/${name}.json`, import.meta.url), "utf8")) as { title: string; plan: string[]; steps: StepDraft[] };

function write(name: string) {
  const lesson = example(name);
  let ws = createWorkspace(lesson.title, lesson.plan);
  const results = lesson.steps.map((step, i) => {
    const out = writeStep(ws, ws.plan[i]!.id, step, registry);
    ws = out.workspace;
    return out;
  });
  return { ws, results };
}

describe("example lessons with diagrams", () => {
  it("handshakes passes every check without warnings", () => {
    const { ws, results } = write("handshakes");
    expect(Object.keys(ws.steps)).toHaveLength(ws.plan.length);
    expect(results.flatMap((r) => r.warnings)).toEqual([]);
  });

  it("reveals handshakes one by one as k plays, then fills a staircase row by row with them", () => {
    const { ws } = write("handshakes");
    const first = buildStage(ws, "s1", registry);
    const room = first.items[0]!;
    expect(room.kind).toBe("diagram.scene");
    expect(room.live).toEqual({ "links.shakes.shown": "k" });
    expect((room.state as { links: { shown: number }[] }).links[0]!.shown).toBe(0);
    const second = buildStage(ws, "s2", registry).items;
    expect(second.map((i) => i.kind)).toEqual(["diagram.scene"]);
    expect(second[0]!.live).toMatchObject({ "links.shakes.shown": "j", "groups.stairs.count": "H", "groups.stairs.filled": "j" });
  });
});
