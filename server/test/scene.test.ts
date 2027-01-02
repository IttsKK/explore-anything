import { expect, it } from "vitest";
import { ScopeModel, sampleScopes, buildStage, createWorkspace, Registry, writeStep } from "@explore/engine";
import { builtInKits } from "../src/kits.ts";
import { expandScene, Scene } from "../src/scene.ts";
import { connect, testKit } from "./fixture.ts";

it("accepts the shipped example of every registered component through scene", () => {
  const registry = new Registry(builtInKits);
  for (const kit of builtInKits) for (const component of kit.components) {
    const kind = kit.id + "." + component.type;
    const content = expandScene(Scene.parse({kind,state:component.example}),{text:"Observe."});
    const { workspace } = writeStep(createWorkspace(kind,["Example"]),"s1",content,registry);
    expect(buildStage(workspace,"s1",registry).items[0]?.kind).toBe(kind);
  }
});

it("builds a live component, controls and formatted measurements from one MCP request", async () => {
  const {client,bridge} = await connect();
  const scene = {kind:"test.dial",state:{value:{"=":"total"}},vary:{price:{value:4,min:1,max:8}},measure:{total:{expr:"price*3",label:"Total",format:"$0.00"}}};
  const args = {workspace:"ws-1",step:"s1",text:"Three cost {total}.",scene};
  const result = await client.callTool({name:"write_step",arguments:args});
  expect(result.isError).toBeFalsy();
  const req = bridge.sent[0];
  if (req?.op !== "write_step") throw Error("No step");
  const registry = new Registry([testKit]);
  const {workspace,step} = writeStep(createWorkspace("Price",["Try"]),"s1",req.content,registry);
  expect(step.controls).toEqual(["price"]);
  expect(step.readouts).toEqual([{label:"Total",of:"total"}]);
  expect(buildStage(workspace,"s1",registry).items[0]?.state.value).toBe(12);
  const bad = await client.callTool({name:"write_step",arguments:{...args,scene:{...scene,vary:{price:{value:5,min:1,max:2}}}}});
  expect(bad.isError).toBe(true);
  expect(bridge.sent).toHaveLength(1);
});

it("uses a kit's published number directly without exposing a second slider", () => {
  const scene = Scene.parse({
    kind:"test.dial", state:{value:{"=":"mode"}},
    vary:{mode:{choices:["Off","On"]}}, measure:{reading:{property:"value",label:"Reading"}}
  });
  const content = expandScene(scene,{text:"The dial shows {reading}."});
  const registry = new Registry([testKit]);
  const {workspace,step} = writeStep(createWorkspace("Test",["Try"]),"s1",content,registry);
  const stage = buildStage(workspace,"s1",registry);
  const model = new ScopeModel(stage.values,stage.formulas);
  expect(model.clamp("reading",950)).toBe(950);
  expect(sampleScopes(model,["reading","mode"]).map(s=>s.mode)).toEqual([0,1]);
  expect(step.controls).toEqual(["mode"]);
  expect(stage.values.mode).toMatchObject({control:"toggle",min:0,max:1});
  expect(stage.bindings[0]).toMatchObject({from:{component:stage.items[0]!.id,property:"value"},to:{value:"reading"}});
  expect(step.readouts).toEqual([{of:"reading",label:"Reading"}]);
});

it("the documented coffee scene keeps both readouts tied to the kit across the ceiling threshold", async () => {
  const { readFileSync } = await import("node:fs");
  const { applyChanges,propagate } = await import("@explore/engine");
  const { bindMarket,outcome } = await import("../../kits/math/src/market/model.ts");
  const { market } = await import("../../kits/math/src/market/spec.ts");
  const doc = readFileSync(new URL("../../docs/kits/authoring.md",import.meta.url),"utf8");
  const { scene, text } = JSON.parse(doc.split("```json\n")[1]!.split("```")[0]!);
  const content = expandScene(Scene.parse(scene),{text});
  const registry = new Registry(builtInKits);
  const { workspace, warnings } = writeStep(createWorkspace("Coffee",["Cap"]),"s1",content,registry);
  expect(warnings).toEqual([]);
  const initial = buildStage(workspace,"s1",registry);
  for (const cap of [2,3,4,5,6]) {
    const {stage} = applyChanges(initial,[{do:"set",values:{cap}}],registry);
    const state = market.state.parse(stage.items[0]!.state);
    const {price,shortage} = outcome(state,bindMarket(state));
    const result = propagate(stage,"coffee",{price:price!,shortage},registry);
    expect(result.values.actual).toBeCloseTo(Math.min(cap,4));
    expect(result.values.gap).toBeCloseTo(Math.max(0,16-4*cap));
  }
});

it("rejects a live spending rate masked by every recipient", () => {
  const scene = Scene.parse({kind:"flow.distribution",state:{
    rounds:3,spend:{"=":"rate"},recipients:[
      {id:"a",label:"A",spend:0.4},{id:"b",label:"B",spend:0.5}
    ]
  },vary:{rate:{value:0.4,min:0,max:1}}});
  expect(() => writeStep(createWorkspace("Pool",["Split"]),"s1",
    expandScene(scene,{text:"Move the rate."}),new Registry(builtInKits))).toThrow(expect.objectContaining({issues:expect.arrayContaining([expect.stringContaining("overrides the shared spend control")])}));
});

it("keeps playback visible when the split already has its own handle", () => {
  const scene = Scene.parse({kind:"flow.distribution",state:{
    at:{"=":"t"}, rounds:3, recipients:[
      {id:"a",label:"A",share:{"=":"split"},spend:{"=":"first"}},
      {id:"b",label:"B",share:{"=":"100-split"},spend:{"=":"second"}}
    ]
  },vary:{split:{value:50,min:0,max:100},first:{value:0.4,min:0,max:1},
    second:{value:0.7,min:0,max:1},t:{value:0,min:0,max:4,play:{}}}});
  expect(expandScene(scene,{text:"Compare rounds."}).controls).toEqual(["first","second","t"]);
  const input = expandScene(scene,{text:"Compare rounds.",controls:["split","first","second"]});
  const result = writeStep(createWorkspace("Pool",["Split"]),"s1",input,new Registry(builtInKits));
  expect(result.step.controls).toEqual(["t","first","second"]);
});

it("rejects a round control whose later positions silently repeat the last round", () => {
  const scene = Scene.parse({kind:"diagram.scene",state:{
    groups:[{id:"teams",count:{"=":"n"},layout:"circle"}],
    links:[{id:"games",in:"teams",pattern:"rounds",round:{"=":"r"}}]
  },vary:{n:{value:18,min:6,max:18,step:1},r:{value:1,min:1,max:17}}});
  const write = (controls:string[]) => writeStep(createWorkspace("League",["Matches"]),"s1",
    expandScene(scene,{text:"Follow a round.",controls}),new Registry(builtInKits));
  expect(()=>write(["n","r"])).toThrow(expect.objectContaining({issues:expect.arrayContaining([expect.stringContaining("only 5 rounds")])}));
  expect(write(["r"]).step.changes.at(-1)).toMatchObject({do:"define",values:{r:{step:1}}});
});

it("takes one component to remove as id or ids", async () => {
  const {client,bridge} = await connect();
  await client.callTool({name:"write_step",arguments:{workspace:"ws-1",step:"s1",text:"Gone.",changes:[{do:"remove",id:"a"}]}});
  const req = bridge.sent[0];
  expect(req?.op === "write_step" && req.content.changes).toEqual([{do:"remove",ids:["a"]}]);
});

it("one that fills the picture takes the last one's place, under a new id or the same one", () => {
  const registry = new Registry(builtInKits);
  let ws = createWorkspace("Cube",["Solve","Practise","Again"]);
  const add = (step: string, kind: string, id: string, state: object) => { ws = writeStep(ws,step,expandScene(Scene.parse({kind,id,state}),{text:"Try it."}),registry).workspace; return buildStage(ws,step,registry).items.map((i) => `${i.id} ${i.kind}`); };
  expect(add("s1","cube.guide","cube",{goal:"learn",method:"pairs"})).toEqual(["cube cube.guide"]);
  expect(add("s2","cube.drill","practice",{topic:"f2l"})).toEqual(["practice cube.drill"]);
  expect(add("s3","cube.drill","practice",{topic:"yellowCross"})).toEqual(["practice cube.drill"]);
});
