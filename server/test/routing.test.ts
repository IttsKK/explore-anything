import { expect, it } from "vitest";
import { componentEntries, createSearch } from "../src/discovery.ts";
import { builtInKits } from "../src/kits.ts";
import { createRecipes } from "../src/recipes.ts";
import { scratch } from "../../test/scratch.ts";

const search = createSearch([...componentEntries(builtInKits), ...createRecipes(builtInKits, scratch("routing")).entries]);
const cases = [
  ["Why does a heavier ball fall faster in air?", "physics.world"],
  ["What angle makes a box slide down a ramp?", "physics.world"],
  ["Why doesn't the moon crash into Earth?", "physics.world"],
  ["How do I freeze motion in a photo?", "camera.photo"],
  ["Why is the background blurry behind my subject?", "camera.photo"],
  ["How does the lens bend light rays?", "camera.optics"],
  ["How does shutter speed affect exposure?", "camera.photo"],
  ["Explain supply and demand graphs, and elasticity", "math.market"],
  ["What happens if there is a price ceiling?", "math.market"],
  ["Plot the slope of a curve", "math.plot"],
  ["How do I add two negative numbers?", "math.numberline"],
  ["Show me the angles of a triangle", "math.geometry"],
  ["How do matrices rotate vectors?", "math.vectors"],
  ["How many handshakes between ten people?", "diagram.scene"],
  ["How many round trips does a client server handshake take?", "flow.sequence"],
  ["How do packets reroute when a cable breaks?", "flow.chart"],
] as const;

it.each(cases)("%s", (query, kind) => {
  const hits = search(query);
  expect(hits[0]?.requires ?? [hits[0]?.id]).toContain(kind);
  expect(hits.some(hit => hit.id === "sketch.drawing")).toBe(false);
});

it("supports the actual query plus kind and physics field requests from fresh trials", async () => {
  const { connect, MockBridge, text } = await import("./fixture.ts");
  const { Settings } = await import("@explore/protocol");
  const { client } = await connect(new MockBridge(), Settings.parse({}), builtInKits);
  for (const [query, kind] of [["heavier ball falls faster in air", "physics.world"], ["portrait background blur", "camera.photo"]]) {
    const args = { query, kinds: [kind] };
    const reply = await client.callTool({ name: "list_kits", arguments: args });
    expect(reply.isError, text(reply)).toBeFalsy();
    const component = JSON.parse(text(reply))[0].components[0];
    if (kind === "physics.world") {
      expect(component.topics).toContain("bodies");
      const lookup = async (extra: object) => text(await client.callTool({name:"list_kits", arguments:{...args, ...extra}}));
      const part = await lookup({topic:"bodies"});
      expect(JSON.parse(part).schema.type).toBe("array");
      expect(part.length).toBeLessThan((await lookup({detail:"schema"})).length / 2);
    }
  }
});

it("keeps physics discoverable without recommending the retired ramp", () => {
  const physics = builtInKits.filter(kit => kit.id === "physics");
  const recipes = createRecipes(physics, scratch("physics"));
  const hits = createSearch([...componentEntries(physics), ...recipes.entries])("static friction on an inclined plane");
  expect(hits[0]?.id).toBe("physics.world");
  expect(() => recipes.load("ramp")).toThrow();
  expect(() => recipes.load("four-stroke")).toThrow();
});

it("finds a compensated portrait setup without Sketch", () => {
  const camera = builtInKits.filter(kit => kit.id === "camera");
  const recipes = createRecipes(camera, scratch("camera"));
  const hits = createSearch([...componentEntries(camera), ...recipes.entries])("I want a blurry background in portraits. How do I get it?");
  expect(hits[0]).toMatchObject({id:"portrait-blur", requires:["camera.photo"]});
  expect(recipes.load("portrait-blur").controls).toEqual(["D"]);
});

it("keeps matching reusable scenes visible when an agent asks for a kind and topic together", async () => {
  const {connect, MockBridge, text} = await import("./fixture.ts");
  const {Settings} = await import("@explore/protocol");
  const {client} = await connect(new MockBridge(),Settings.parse({}),builtInKits);
  const response = await client.callTool({name:"list_kits",arguments:{
    query:"airplane wing airfoil lift: angle of attack, airflow deflected downward",kinds:["sketch.drawing"]
  }});
  const kit = JSON.parse(text(response))[0];
  expect(kit.recipes[0].id).toBe("wing-lift");
  expect(kit.components[0].kind).toBe("sketch.drawing");
});
