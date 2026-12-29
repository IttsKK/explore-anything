import { Settings } from "@explore/protocol";
import { createWorkspace, Registry, writeStep } from "@explore/engine";
import { describe, expect, it } from "vitest";
import { techniqueIds } from "../src/techniques.ts";
import { showcases } from "../src/showcases.ts";
import { explainerGuide, teachingGuide } from "../src/guide.ts";
import { builtInKits } from "../src/kits.ts";
import { connect, MockBridge, text } from "./fixture.ts";

describe("worked examples and the guide", () => {
  it("only offers registered showcases from a clean install", async () => {
    const { client } = await connect(new MockBridge(), Settings.parse({}), builtInKits);
    for (const { id } of showcases) {
      const response = await client.callTool({ name: "list_kits", arguments: { recipe: id } });
      expect(JSON.parse(text(response)).id).toBe(id);
    }
    for (const recipe of ["cover5-gpu", "cover4-flight", "boiler"]) {
      expect((await client.callTool({ name: "list_kits", arguments: { recipe } })).isError).toBe(true);
    }
  });

  it("returns a small technique that can be written as a lesson step", async () => {
    const { client } = await connect(new MockBridge(), Settings.parse({}), builtInKits);
    const registry = new Registry(builtInKits);
    for (const technique of techniqueIds) {
      const out = text(await client.callTool({ name: "list_kits", arguments: { technique } }));
      expect(out.length).toBeLessThan(2000);
      const workspace = createWorkspace("Technique", ["Try it"]);
      let warnings: string[];
      try {
        ({ warnings } = writeStep(workspace, workspace.plan[0]!.id, JSON.parse(out).step, registry));
      } catch (error) {
        throw new Error(`${technique}: ${JSON.stringify(error)}`, { cause: error });
      }
      expect(warnings, technique).toEqual([]);
    }
  });

  it("can inspect one Sketch shape without receiving the whole drawing schema", async () => {
    const { client } = await connect(new MockBridge(), Settings.parse({}), builtInKits);
    const kinds = ["sketch.drawing"];
    const compact = text(await client.callTool({ name: "list_kits", arguments: { kinds } }));
    expect(compact.length).toBeLessThan(4000);
    expect(JSON.parse(compact)[0].components[0].topics).toContain("path");
    const path = text(await client.callTool({ name: "list_kits", arguments: { kinds, topic: "path" } }));
    expect(path.length).toBeLessThan(6000);
    expect(JSON.parse(path)).toMatchObject({ topic: "path", schema: { properties: { points: expect.any(Object) } } });
  });

  it("keeps historic references out of the agent tools", async () => {
    const { client } = await connect();
    const tools = await client.listTools();
    expect(tools.tools.find(t => t.name === "list_kits")?.inputSchema.properties).not.toHaveProperty("examples");
  });

  it("starts on the real thing, in their hands, and every act gets an answer", () => {
    const guide = teachingGuide();
    expect(guide.length).toBeLessThan(4200);
    expect(guide).toMatch(/Start on the real thing/);
    for (const kind of ["Try", "Call it", "The last step"]) expect(guide).toContain(`- ${kind}`);
    expect(guide).toMatch(/isn't publicly known/);
    expect(explainerGuide().length).toBeLessThan(4200);
    expect(explainerGuide()).toMatch(/Go deeper, then further/);
  });
});
