import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Settings } from "@explore/protocol";
import { createWorkspace, Registry, writeStep, toDocument, fromDocument } from "@explore/engine";
import { afterEach, expect, it, vi } from "vitest";
import bank from "../../docs/kits/coverage.json";
import { scratch } from "../../test/scratch.ts";
import { componentEntries, createSearch, type Entry } from "../src/discovery.ts";
import { builtInKits } from "../src/kits.ts";
import { createRecipes } from "../src/recipes.ts";
import { installRecipe } from "../src/install-recipe.ts";
import { connect, MockBridge, text } from "./fixture.ts";

afterEach(() => vi.unstubAllEnvs());

const cases = bank.questions.filter(q => q.role);
const components = componentEntries(builtInKits);
for (const q of cases) {
  it("retrieves suitable tools for " + q.id, () => {
    vi.stubEnv("EXPLORE_SHARED_ONLY", q.role === "generalisation" ? "1" : "0");
    const search = createSearch([...components, ...createRecipes(builtInKits).entries]);
    for (const query of [q.question, q.paraphrase!]) {
      const results = search(query);
      expect(results.slice(0, 3).some(r => !r.fallback && q.acceptable!.includes(r.id)), JSON.stringify(results)).toBe(true);
      expect(Buffer.byteLength(JSON.stringify(results))).toBeLessThanOrEqual(2000);
    }
  });
}

it("keeps a bounded shortlist with 5000 extra packages", () => {
  const packages = Array.from({length: 5000}, (_, i): Entry => ({
    type: "recipe", id: "module-" + i, use: "Shared demonstration", terms: ["example", "topic" + i],
  }));
  const search = createSearch([...components, ...packages]);
  expect(search("topic4123")[0]?.id).toBe("module-4123");
  expect(search("zzxyunknown")).toMatchObject([{id:"sketch.drawing",fallback:true}]);
  const times = Array.from({length: 100}, () => {
    const start = performance.now();
    const results = search("shared example");
    expect(results).toHaveLength(5);
    return performance.now() - start;
  }).sort((a,b) => a-b);
  console.log("5000 packages, broad query p95 ms", times[94]);
  expect(times[94]).toBeLessThan(50);
});

it("expands the engine into ordinary step data with the agent's own explanation", async () => {
  const { client, bridge } = await connect(new MockBridge(), Settings.parse({}), builtInKits);
  const reply = await client.callTool({name:"list_kits",arguments:{recipe:"four-stroke"}});
  expect(JSON.parse(text(reply)).inputs.deg).toMatchObject({ min: 0, max: 720 });
  expect(JSON.parse(text(reply)).exampleChange).toEqual({do:"set", values:{deg:720}});
  const personal = "Compare the two turns with your motorcycle. Watch the intake valve as the piston drops. Does it open again on the very next turn?";
  const result = await client.callTool({name:"write_step",arguments:{workspace:"ws-1",step:"s1",recipe:"four-stroke",text:personal}});
  expect(result.isError, text(result)).toBeFalsy();
  const req = bridge.sent.at(-1);
  if (req?.op !== "write_step") throw Error("Missing expanded step");
  expect(req.content.text).toBe(personal);
  const workspace = createWorkspace("Engine", ["Try"]);
  const stepId = workspace.plan[0]!.id;
  const written = writeStep(workspace, stepId, req.content, new Registry(builtInKits));
  expect(written.warnings).toEqual([]);
  vi.stubEnv("EXPLORE_SHARED_ONLY", "1");
  const saved = JSON.stringify(toDocument(written.workspace, builtInKits));
  const reopened = fromDocument(JSON.parse(saved));
  expect(reopened.steps[stepId]?.changes).toEqual(written.workspace.steps[stepId]?.changes);
  expect(reopened.steps[stepId]?.text).toBe(personal);
});

it("reads only selected local bodies and checks requirements", () => {
  const root = scratch("recipes");
  const descriptor = {id:"local",version:"1.0.0",use:"test",terms:["test"],requires:["sketch.drawing"]};
  writeFileSync(join(root,"index.json"), JSON.stringify({version:1,recipes:[descriptor]}));
  const recipes = createRecipes(builtInKits, root);
  expect(recipes.entries.some(e => e.id === "local")).toBe(true);
  expect(() => recipes.load("local")).toThrow();
  writeFileSync(join(root,"local-1.0.0.json"), JSON.stringify({text:"From disk"}));
  expect(recipes.load("local").text).toBe("From disk");
  expect(() => createRecipes([], root).load("local")).toThrow();
});

it("withholds complete examples and specialist packages in shared runs",async () => {
  vi.stubEnv("EXPLORE_SHARED_ONLY","1");
  const {client} = await connect(new MockBridge(),Settings.parse({}),builtInKits);
  for (const args of [{recipe:"bike-pump"},{recipe:"four-stroke"}]) {
    expect((await client.callTool({name:"list_kits",arguments:args})).isError).toBe(true);
  }
});

it("installs a valid package and keeps the working version after a rejected upgrade", () => {
  const root = scratch("installed");
  const source = scratch("package");
  const descriptor = {id:"sample", version:"1.0.0", use:"test", terms:["test"], requires:["sketch.drawing"]};
  writeFileSync(join(source, "recipe.json"), JSON.stringify(descriptor));
  const body = createRecipes(builtInKits, root).load("linked-motion");
  writeFileSync(join(source, "step.json"), JSON.stringify(body));
  expect(installRecipe(source, builtInKits, root)).toBe("sample");
  writeFileSync(join(source, "step.json"), JSON.stringify({...body, controls:["undefinedValue"]}));
  expect(() => installRecipe(source, builtInKits, root)).toThrow();
  expect(createRecipes(builtInKits, root).load("sample")).toEqual(body);
});

it("finds the engine from a learner’s observation without naming the recipe", () => {
  const search = createSearch([...components, ...createRecipes(builtInKits).entries]);
  for (const question of [
    "I ride a motorbike. Why does the piston go down twice if only one stroke gives power?",
    "I am new to cars. Why do the valves only open once in two turns?",
    "Why does the camshaft run at half speed?",
    "What happens just before the spark plug fires?",
  ]) {
    expect(search(question).slice(0, 3).map(result => result.id), question).toContain("four-stroke");
  }
});

it("avoids recommending a specialist from incidental words in its description", () => {
  const search = createSearch([...components, ...createRecipes(builtInKits).entries]);
  expect(search("Why does a diesel truck use a different fuel?").some(r => r.id === "four-stroke")).toBe(false);
});

it("keeps recipe details compact and applies the suggested follow-up without duplicating the scene", async () => {
  const {client, bridge} = await connect(new MockBridge(), Settings.parse({}), builtInKits);
  const registry = new Registry(builtInKits);
  for (const entry of createRecipes(builtInKits).entries.filter(e => e.type === "recipe")) {
    const reply = text(await client.callTool({name:"list_kits", arguments:{recipe:entry.id}}));
    expect(Buffer.byteLength(reply), entry.id).toBeLessThan(2400);
    const info = JSON.parse(reply);
    expect(info.exampleChange?.do, entry.id).toBe("set");
    const ws = createWorkspace(entry.id, ["Explore", "Compare"]);
    const result = await client.callTool({ name:"write_step", arguments:{
      workspace:"ws-1", step:ws.plan[0]!.id, recipe:entry.id, text:info.text,
    }});
    expect(result.isError, text(result)).toBeFalsy();
    const request = bridge.sent.at(-1);
    if (request?.op !== "write_step") throw Error("Expected write_step");
    const first = writeStep(ws, ws.plan[0]!.id, request.content, registry);
    expect(first.warnings, entry.id).toEqual([]);
    const second = writeStep(first.workspace, ws.plan[1]!.id, {
      text:"Compare this setting with your starting point. Which part changed?",
      changes:[info.exampleChange], controls:info.controls,
    }, registry);
    expect(second.warnings, entry.id).toEqual([]);
  }
});

it("exposes the flight model limits and live readouts for follow-up questions", async () => {
  const { client } = await connect(new MockBridge(), Settings.parse({}), builtInKits);
  const lookup = async (args: Record<string, string>) =>
    JSON.parse(text(await client.callTool({ name: "list_kits", arguments: args })));
  // With live scenes around, sketch recipes are there for the asking but not offered.
  const results = await lookup({ query: "Why does lift decrease past the stall angle?" });
  expect(results.slice(0, 2).map((r: { id: string }) => r.id).sort()).toEqual(["Live.fluid", "scene.live"]);
  expect(results.map((r: { id: string }) => r.id)).not.toContain("wing-lift");
  const info = await lookup({ recipe: "wing-lift" });
  expect(info.use).toContain("fixed 100 kt");
  expect(info.inputs.aoa).toMatchObject({ min: -2, max: 20 });
  expect(info.readouts).toEqual(expect.arrayContaining([expect.objectContaining({ of: "lift" })]));
});

it("finds the GPU race and exposes both its workload and time controls", async () => {
  const { client } = await connect(new MockBridge(), Settings.parse({}), builtInKits);
  const lookup = async (args: Record<string, string>) =>
    JSON.parse(text(await client.callTool({ name: "list_kits", arguments: args })));
  const info = await lookup({ recipe: "gpu-parallel" });
  expect(info.use).toContain("8 setup ticks");
  expect(info.items[0].tappable).toEqual(["CPU core", "GPU lanes", "Setup", "Time bars", "Batches", "Speed-up"]);
  expect(info.inputs.W).toMatchObject({ min: 1, max: 256, value: 96 });
  expect(info.inputs.t).toMatchObject({ min: 0, max: 256 });
  expect(info.walkthrough.map((point: {at: {t: number}}) => point.at.t)).toEqual([0, 12, 20, 256]);
  expect(info.exampleChange).toEqual({do: "set", values: {W: 96, t: 12}});
});

it("exposes the color exercise and its built-in goal for both spellings", async () => {
  const { client } = await connect(new MockBridge(), Settings.parse({}), builtInKits);
  const lookup = async (args: Record<string, string>) =>
    JSON.parse(text(await client.callTool({ name: "list_kits", arguments: args })));
  const search = createSearch([...components, ...createRecipes(builtInKits).entries]);
  for (const query of ["Explain color theory", "Show me a colour wheel", "How can I improve text contrast?"]) expect(search(query)[0]!.id).toBe("colour-palette");
  const info = await lookup({recipe:"colour-palette"});
  expect(info.task.type).toBe("goal");
  expect(info.controls).toHaveLength(3);
});

it("from-scratch runs cannot retrieve prewritten steps even by exact id", () => {
  vi.stubEnv("EXPLORE_SHARED_ONLY", "components");
  const recipes = createRecipes(builtInKits);
  expect(recipes.entries).toEqual([]);
  expect(() => recipes.load("wing-lift")).toThrow();
});

it("routes fresh demo questions using only component descriptions", async () => {
  const { default: demos } = await import("../../docs/kits/demos.json");
  const search = createSearch(components);
  for (const q of demos.questions) {
    const kind = { Combinatorics:"diagram.scene", Physics:"physics.world", Economics:"flow.distribution", Budgeting:"flow.distribution" }[q.domain];
    expect(search(q.question).slice(0,3).map(hit=>hit.id),q.id).toContain(kind);
  }
});

it("offers bounded teaching ideas independently of component search", async () => {
  const { client } = await connect();
  for (const ideas of ["Compare economic systems", "How do planes fly?", "GPU vs CPU", "unfamiliar subject"]) {
    const reply = text(await client.callTool({name:"list_kits",arguments:{ideas}}));
    expect(reply.length).toBeLessThan(1200);
    expect(reply).not.toContain("flow.chart");
    expect(JSON.parse(reply).ideas.length).toBe(ideas === "unfamiliar subject" ? 0 : ideas.startsWith("GPU") ? 2 : 1);
  }
  expect(createSearch(components)("supply demand price ceiling")[0]?.id).toBe("math.market");
});

it("surfaces animation for motion through a group even with incidental matches", () => {
  const search = createSearch(components);
  for (const query of ["cars following each other, braking wave propagating backward", "wave motion along a rope"]) {
    expect(search(query)[0]).toMatchObject({ id: "sketch.drawing", use: expect.stringContaining("time control") });
  }
});

it("puts a component made for the thing they named first, and answers for it by name", async () => {
  const { client } = await connect(new MockBridge(), Settings.parse({}), builtInKits);
  const ask = async (args: Record<string, string>) =>
    text(await client.callTool({ name: "list_kits", arguments: args }));
  for (const query of ["Rubik's cube F2L", "teach me f2l on my rubiks cube", "how do I get into speedcubing"]) {
    const hits = JSON.parse(await ask({ query }));
    expect(hits[0].id, query).toBe("cube.guide");
    expect(hits[0].use).toContain("list_kits(");
    expect(JSON.stringify(hits)).not.toContain("Nothing ready-made");
  }
  // Only the thing itself: other cubes and turns still start from a live scene.
  for (const query of ["volume of a cube", "how does an ice cube melt", "how a knot is tied"])
    expect(JSON.parse(await ask({ query }))[0].id, query).toBe("scene.live");
  for (const component of ["cube.guide", "Cube", "Rubik's Cube", "physics.world"]) {
    const [kit] = JSON.parse(await ask({ component }));
    expect(kit.components[0].fields, component).toBeTruthy();
  }
  expect(JSON.parse(await ask({ component: "Flow" })).tag).toBe("Flow");
  expect(await ask({ component: "nonsense" })).toContain("cube.guide");
});

it("says what's made for the thing they named however an agent asks, and once more before a lesson opens without it", async () => {
  const lesson = { title: "F2L on your cube", topic: "Rubik's Cube", chapters: [{ title: "Pairs", steps: ["One", "Two"] }], answer: "The corner and its edge go in together.", facts: ["Four pairs fill two layers"], play: ["Press send; expects one to arrive; none do"], objections: ["Some pairs need moving out first"] };
  const start = async () => {
    const { client } = await connect(new MockBridge(), Settings.parse({}), builtInKits);
    return async (name: string, args: Record<string, unknown>) => text(await client.callTool({ name, arguments: args }));
  };
  // Cursor sent these together, and the query was dropped without a word.
  for (const args of [
    { ideas: "Teach F2L on a Rubik's cube", query: "twisty puzzle corner edge pair" },
    { ideas: "Teach F2L on a Rubik's cube" },
    { component: "Live", query: "3D Rubik's cube beginner solve" },
  ]) {
    const ask = await start();
    expect(await ask("list_kits", args), JSON.stringify(args)).toContain('kinds:[\\"cube.guide\\"]');
    expect(await ask("open_lesson", lesson)).not.toContain("Not opened yet");
  }
  const ask = await start();
  expect(await ask("open_lesson", lesson)).toContain("Not opened yet");
  expect(await ask("open_lesson", lesson)).not.toContain("Not opened yet");
  const other = await start();
  expect(await other("open_lesson", { ...lesson, title: "How ice floats", topic: "Water" })).not.toContain("Not opened yet");
  expect(JSON.parse(await other("list_kits", { ideas: "How do planes fly?", query: "airflow over a wing" })).found[0].id).toBeTruthy();
});
